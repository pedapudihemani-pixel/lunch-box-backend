import {
  Controller,
  Get,
  HttpStatus,
  Injectable,
  Logger,
  Module,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsLatitude, IsLongitude, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { appConfig } from '../config/app.config';
import { AppException } from '../common/exceptions/app.exception';
import { decodePolyline, haversineKm, round1 } from '../common/helpers/geo.helper';
import { ok } from '../common/helpers/response.helper';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Roles } from '../common/decorators/auth.decorators';

export interface RouteInfo {
  distanceKm: number;
  durationMinutes: number;
  points: Array<[number, number]>;
}

interface CachedPlace {
  placeId: string;
  label: string;
  area: string;
  pincode: string;
  lat: number;
  lng: number;
}

const OSM_HEADERS = {
  'User-Agent': 'LunchBoxVizag/2.0 (support@lunchboxvizag.in)',
  Accept: 'application/json',
};

@Injectable()
export class MapsService {
  private readonly logger = new Logger('Maps');
  private readonly base = 'https://maps.googleapis.com/maps/api';
  private readonly osmCache = new Map<string, CachedPlace>();

  private async callGoogle(path: string, params: Record<string, string>) {
    const key = appConfig.googleMapsApiKey;
    if (!key) throw new Error('NO_GOOGLE_KEY');
    const url = `${this.base}/${path}/json?${new URLSearchParams({ ...params, key })}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const body = (await res.json()) as Record<string, any>;
    if (body.status !== 'OK' && body.status !== 'ZERO_RESULTS') {
      throw new Error(`Google ${path}: ${body.status} ${body.error_message || ''}`);
    }
    return body;
  }

  private async searchOsm(query: string) {
    // 1. Try Photon (OSM prefix autocomplete biased to Visakhapatnam)
    try {
      const pUrl =
        'https://photon.komoot.io/api/?' +
        new URLSearchParams({
          q: query,
          lat: String(appConfig.mapsBias.lat),
          lon: String(appConfig.mapsBias.lng),
          limit: '8',
          lang: 'en',
        });
      const pRes = await fetch(pUrl, { headers: OSM_HEADERS, signal: AbortSignal.timeout(6000) });
      if (pRes.ok) {
        const pData = (await pRes.json()) as { features?: any[] };
        const features = (pData.features || []).filter((f) => {
          const coords = f.geometry?.coordinates;
          if (!Array.isArray(coords) || coords.length < 2) return false;
          const [lng, lat] = coords;
          return haversineKm(appConfig.mapsBias.lat, appConfig.mapsBias.lng, lat, lng) <= 80;
        });
        if (features.length > 0) {
          return features.map((f, idx) => {
            const props = f.properties || {};
            const [lng, lat] = f.geometry.coordinates;
            const placeId = `osm_p_${props.osm_id || idx}_${Math.round(lat * 1e4)}`;
            const label = props.name || props.street || props.district || query;
            const areaParts = [props.street, props.district, props.city || 'Visakhapatnam', props.state]
              .filter((v, i, a) => v && v !== label && a.indexOf(v) === i);
            const area = areaParts.join(', ') || 'Visakhapatnam, Andhra Pradesh';
            const pincode = props.postcode || '';
            this.osmCache.set(placeId, { placeId, label, area, pincode, lat, lng });
            return { placeId, label, area };
          });
        }
      }
    } catch (err) {
      this.logger.warn(`Photon autocomplete fallback to Nominatim: ${(err as Error).message}`);
    }

    // 2. Fallback to Nominatim
    const q = query.toLowerCase().includes('visakhapatnam') || query.toLowerCase().includes('vizag')
      ? query
      : `${query}, Visakhapatnam, Andhra Pradesh, India`;
    const url =
      'https://nominatim.openstreetmap.org/search?' +
      new URLSearchParams({
        q,
        format: 'json',
        addressdetails: '1',
        limit: '8',
        countrycodes: 'in',
        viewbox: '83.05,17.95,83.45,17.55',
      });
    const res = await fetch(url, { headers: OSM_HEADERS, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
    const list = (await res.json()) as any[];
    return list.map((item) => {
      const placeId = `osm_${item.place_id}`;
      const display: string = item.display_name || '';
      const parts = display.split(',').map((s: string) => s.trim()).filter(Boolean);
      const label = item.name || parts[0] || query;
      const area = parts.slice(1, 4).join(', ') || 'Visakhapatnam, Andhra Pradesh';
      const pincode = item.address?.postcode || '';
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      const cached: CachedPlace = { placeId, label, area, pincode, lat, lng };
      this.osmCache.set(placeId, cached);
      if (this.osmCache.size > 500) {
        const firstKey = this.osmCache.keys().next().value;
        if (firstKey) this.osmCache.delete(firstKey);
      }
      return { placeId, label, area };
    });
  }

  async search(query: string) {
    const bias = appConfig.mapsBias;
    try {
      const body = await this.callGoogle('place/autocomplete', {
        input: query,
        location: `${bias.lat},${bias.lng}`,
        radius: String(bias.radiusMeters),
        components: 'country:in',
      });
      return (body.predictions || []).map((p: any) => ({
        placeId: p.place_id,
        label: p.structured_formatting?.main_text || p.description,
        area: p.structured_formatting?.secondary_text || '',
      }));
    } catch (googleErr) {
      this.logger.warn(`Google search fallback to OSM: ${(googleErr as Error).message}`);
      try {
        return await this.searchOsm(query);
      } catch (osmErr) {
        this.logger.error(`OSM search failed: ${(osmErr as Error).message}`);
        throw new AppException(
          'Location service is unavailable right now',
          'MAPS_UNAVAILABLE',
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
    }
  }

  async place(placeId: string) {
    if (placeId.startsWith('osm_')) {
      const cached = this.osmCache.get(placeId);
      if (cached) return cached;
      throw AppException.notFound('Place not found. Please search again.');
    }
    try {
      const body = await this.callGoogle('place/details', {
        place_id: placeId,
        fields: 'place_id,name,formatted_address,geometry,address_components',
      });
      const r = body.result;
      if (!r) throw AppException.notFound('Place not found');
      return {
        placeId: r.place_id,
        label: r.name,
        area: r.formatted_address,
        pincode: this.component(r.address_components, 'postal_code'),
        lat: r.geometry.location.lat,
        lng: r.geometry.location.lng,
      };
    } catch (err) {
      if (err instanceof AppException) throw err;
      throw new AppException(
        'Location details unavailable right now',
        'MAPS_UNAVAILABLE',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  async reverse(lat: number, lng: number) {
    try {
      const body = await this.callGoogle('geocode', { latlng: `${lat},${lng}` });
      const r = body.results?.[0];
      if (!r) throw AppException.notFound('No address found for this location');
      const label =
        this.component(r.address_components, 'premise') ||
        this.component(r.address_components, 'route') ||
        this.component(r.address_components, 'sublocality_level_1') ||
        r.formatted_address.split(',')[0];
      return {
        label,
        area: r.formatted_address,
        pincode: this.component(r.address_components, 'postal_code'),
        lat,
        lng,
      };
    } catch (googleErr) {
      this.logger.warn(`Google reverse fallback to OSM: ${(googleErr as Error).message}`);
      try {
        const url =
          'https://nominatim.openstreetmap.org/reverse?' +
          new URLSearchParams({
            lat: String(lat),
            lon: String(lng),
            format: 'json',
            addressdetails: '1',
          });
        const res = await fetch(url, { headers: OSM_HEADERS, signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
        const data = (await res.json()) as any;
        const addr = data.address || {};
        const label =
          data.name ||
          addr.road ||
          addr.suburb ||
          addr.neighbourhood ||
          addr.city_district ||
          'Visakhapatnam';
        const area = data.display_name || `${label}, Visakhapatnam, Andhra Pradesh`;
        return {
          label,
          area,
          pincode: addr.postcode || '',
          lat,
          lng,
        };
      } catch (osmErr) {
        this.logger.error(`OSM reverse failed: ${(osmErr as Error).message}`);
        throw new AppException(
          'Unable to detect address right now',
          'MAPS_UNAVAILABLE',
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
    }
  }

  async directions(oLat: number, oLng: number, dLat: number, dLng: number): Promise<RouteInfo> {
    try {
      const body = await this.callGoogle('directions', {
        origin: `${oLat},${oLng}`,
        destination: `${dLat},${dLng}`,
        mode: 'driving',
        region: 'in',
      });
      const route = body.routes?.[0];
      const leg = route?.legs?.[0];
      if (!leg) throw new Error('NO_ROUTE');
      return {
        distanceKm: round1(leg.distance.value / 1000),
        durationMinutes: Math.max(1, Math.round(leg.duration.value / 60)),
        points: decodePolyline(route.overview_polyline.points),
      };
    } catch (googleErr) {
      this.logger.warn(`Google directions fallback to OSRM: ${(googleErr as Error).message}`);
      try {
        const url = `https://router.project-osrm.org/route/v1/driving/${oLng},${oLat};${dLng},${dLat}?overview=full&geometries=polyline`;
        const res = await fetch(url, { headers: OSM_HEADERS, signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
        const data = (await res.json()) as any;
        const route = data.routes?.[0];
        if (!route) throw new Error('NO_OSRM_ROUTE');
        return {
          distanceKm: Math.max(0.5, round1(route.distance / 1000)),
          durationMinutes: Math.max(3, Math.round(route.duration / 60)),
          points: decodePolyline(route.geometry),
        };
      } catch {
        const km = Math.max(0.5, round1(haversineKm(oLat, oLng, dLat, dLng) * 1.35));
        return {
          distanceKm: km,
          durationMinutes: Math.max(5, Math.round((km / 18) * 60 + 2)),
          points: [
            [oLat, oLng],
            [dLat, dLng],
          ],
        };
      }
    }
  }

  async routeDistance(oLat: number, oLng: number, dLat: number, dLng: number) {
    const r = await this.directions(oLat, oLng, dLat, dLng);
    return { distanceKm: r.distanceKm, estimatedMinutes: r.durationMinutes };
  }

  private component(components: any[] = [], type: string): string {
    return components.find((c) => c.types?.includes(type))?.long_name || '';
  }
}

class SearchQuery {
  @IsString()
  @IsNotEmpty({ message: 'Enter a location to search' })
  @MaxLength(120)
  query: string;
}

class LatLngQuery {
  @Type(() => Number) @IsLatitude() lat: number;
  @Type(() => Number) @IsLongitude() lng: number;
}

class DirectionsQuery {
  @Type(() => Number) @IsLatitude() originLat: number;
  @Type(() => Number) @IsLongitude() originLng: number;
  @Type(() => Number) @IsLatitude() destLat: number;
  @Type(() => Number) @IsLongitude() destLng: number;
}

@ApiTags('Locations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('customer', 'partner', 'admin')
@Controller('locations')
export class LocationsController {
  constructor(private readonly maps: MapsService) {}

  @Get('search')
  async search(@Query() q: SearchQuery) {
    return ok(await this.maps.search(q.query.trim()));
  }

  @Get('place/:placeId')
  async place(@Param('placeId') placeId: string) {
    return ok(await this.maps.place(placeId));
  }

  @Get('reverse')
  async reverse(@Query() q: LatLngQuery) {
    return ok(await this.maps.reverse(q.lat, q.lng));
  }

  @Get('directions')
  async directions(@Query() q: DirectionsQuery) {
    return ok(await this.maps.directions(q.originLat, q.originLng, q.destLat, q.destLng));
  }
}

@Module({
  controllers: [LocationsController],
  providers: [MapsService],
  exports: [MapsService],
})
export class MapsModule {}
