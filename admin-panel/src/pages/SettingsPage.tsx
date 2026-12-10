import { useEffect, useState, type FormEvent } from 'react';
import {
  Edit3,
  ExternalLink,
  IndianRupee,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { adminApi } from '../api/admin';
import { useAction } from '../hooks/useAction';
import { useApi } from '../hooks/useApi';
import type { Pricing, Zone, ZoneInput } from '../types';
import { formatDateTime, mapsSearchUrl, pluralize } from '../utils/format';
import { Button, IconButton } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState, ErrorState, Skeleton, TableSkeleton } from '../components/ui/Feedback';
import { Field } from '../components/ui/Form';
import { Modal } from '../components/ui/Overlay';

type PricingFields = Omit<Pricing, 'updatedAt'>;

const PRICING_KEYS: (keyof PricingFields)[] = [
  'monthlyFarePerBox',
  'officeMonthlyFarePerBox',
  'includedKm',
  'perKmSurcharge',
  'partnerBasePerOrder',
  'partnerPerKm',
  'partnerPerBox',
];

function toPricingStrings(p: Pricing): Record<keyof PricingFields, string> {
  return {
    monthlyFarePerBox: String(p.monthlyFarePerBox ?? 0),
    officeMonthlyFarePerBox: String(p.officeMonthlyFarePerBox ?? 0),
    includedKm: String(p.includedKm ?? 0),
    perKmSurcharge: String(p.perKmSurcharge ?? 0),
    partnerBasePerOrder: String(p.partnerBasePerOrder ?? 0),
    partnerPerKm: String(p.partnerPerKm ?? 0),
    partnerPerBox: String(p.partnerPerBox ?? 0),
  };
}

export function SettingsPage() {
  return (
    <div className="page settings-grid">
      <PricingSection />
      <ZonesSection />
    </div>
  );
}

function PricingSection() {
  const { data, error, loading, reload, setData } = useApi(() => adminApi.pricing(), []);
  const { busy, run } = useAction();
  const [values, setValues] = useState<Record<keyof PricingFields, string> | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof PricingFields, string>>>({});

  useEffect(() => {
    if (data) {
      setValues(toPricingStrings(data));
      setErrors({});
    }
  }, [data]);

  const setField = (key: keyof PricingFields, val: string) => {
    setValues((prev) => (prev ? { ...prev, [key]: val } : prev));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!values) return;
    const nextErrors: Partial<Record<keyof PricingFields, string>> = {};
    const parsed = {} as PricingFields;

    PRICING_KEYS.forEach((k) => {
      const num = Number(values[k]);
      if (values[k].trim() === '' || Number.isNaN(num) || !Number.isFinite(num) || num < 0) {
        nextErrors[k] = 'Enter a non-negative number.';
      } else {
        parsed[k] = num;
      }
    });

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const updated = await run(() => adminApi.updatePricing(parsed), {
      success: 'Pricing settings saved',
    });
    if (updated) setData(updated);
  };

  return (
    <section className="card">
      <div className="card__header">
        <div>
          <h3 className="card__title cell-icon">
            <IndianRupee size={18} /> Pricing &amp; partner payouts
          </h3>
          <p className="card__sub">
            {data?.updatedAt
              ? `Last updated ${formatDateTime(data.updatedAt)}`
              : 'Controls customer fare estimates and partner earnings per order'}
          </p>
        </div>
        <IconButton label="Refresh pricing" onClick={() => void reload()}>
          <RefreshCw size={16} className={loading ? 'spin' : ''} />
        </IconButton>
      </div>

      {loading && !data ? (
        <div className="stack">
          <Skeleton height={40} />
          <Skeleton height={40} />
          <Skeleton height={40} />
        </div>
      ) : error && !data ? (
        <ErrorState compact message={error} onRetry={() => void reload()} />
      ) : values ? (
        <form className="stack" onSubmit={submit} noValidate>
          <div className="settings-group-title">Customer fares</div>
          <div className="form-grid">
            <Field label="School monthly fare / box (₹)" error={errors.monthlyFarePerBox}>
              <input
                className="input"
                type="number"
                step="any"
                min="0"
                value={values.monthlyFarePerBox}
                onChange={(e) => setField('monthlyFarePerBox', e.target.value)}
              />
            </Field>
            <Field label="Office monthly fare / box (₹)" error={errors.officeMonthlyFarePerBox}>
              <input
                className="input"
                type="number"
                step="any"
                min="0"
                value={values.officeMonthlyFarePerBox}
                onChange={(e) => setField('officeMonthlyFarePerBox', e.target.value)}
              />
            </Field>
            <Field label="Included distance (km)" error={errors.includedKm}>
              <input
                className="input"
                type="number"
                step="any"
                min="0"
                value={values.includedKm}
                onChange={(e) => setField('includedKm', e.target.value)}
              />
            </Field>
            <Field label="Extra distance surcharge (₹/km)" error={errors.perKmSurcharge}>
              <input
                className="input"
                type="number"
                step="any"
                min="0"
                value={values.perKmSurcharge}
                onChange={(e) => setField('perKmSurcharge', e.target.value)}
              />
            </Field>
          </div>

          <div className="divider" />
          <div className="settings-group-title">Partner earnings</div>
          <div className="form-grid">
            <Field label="Base pay per order (₹)" error={errors.partnerBasePerOrder}>
              <input
                className="input"
                type="number"
                step="any"
                min="0"
                value={values.partnerBasePerOrder}
                onChange={(e) => setField('partnerBasePerOrder', e.target.value)}
              />
            </Field>
            <Field label="Per km pay (₹/km)" error={errors.partnerPerKm}>
              <input
                className="input"
                type="number"
                step="any"
                min="0"
                value={values.partnerPerKm}
                onChange={(e) => setField('partnerPerKm', e.target.value)}
              />
            </Field>
            <Field label="Per box bonus (₹/box)" error={errors.partnerPerBox}>
              <input
                className="input"
                type="number"
                step="any"
                min="0"
                value={values.partnerPerBox}
                onChange={(e) => setField('partnerPerBox', e.target.value)}
              />
            </Field>
          </div>

          <div className="section-card__actions">
            {data && (
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setValues(toPricingStrings(data));
                  setErrors({});
                }}
              >
                Reset
              </Button>
            )}
            <Button type="submit" variant="accent" loading={busy} icon={<Save size={16} />}>
              Save pricing
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  );
}

function ZonesSection() {
  const { data, error, loading, reload } = useApi(() => adminApi.zones(), []);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Zone | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Zone | null>(null);

  const zones = data ?? [];

  const openAdd = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (z: Zone) => {
    setEditing(z);
    setModalOpen(true);
  };

  return (
    <section className="card card--flush">
      <div className="card__header card__header--padded">
        <div>
          <h3 className="card__title cell-icon">
            <MapPin size={18} /> Demand zones
          </h3>
          <p className="card__sub">
            {pluralize(zones.length, 'zone')} shown on the delivery partner map
          </p>
        </div>
        <div className="row-actions">
          <IconButton label="Refresh zones" onClick={() => void reload()}>
            <RefreshCw size={16} className={loading ? 'spin' : ''} />
          </IconButton>
          <Button variant="accent" size="sm" icon={<Plus size={15} />} onClick={openAdd}>
            Add zone
          </Button>
        </div>
      </div>

      {loading && !data ? (
        <TableSkeleton rows={4} cols={4} />
      ) : error ? (
        <ErrorState compact message={error} onRetry={() => void reload()} />
      ) : zones.length === 0 ? (
        <EmptyState
          compact
          icon={<MapPin size={24} />}
          title="No demand zones yet"
          description="Add Visakhapatnam neighbourhoods where lunch box orders cluster."
          action={
            <Button variant="accent" size="sm" icon={<Plus size={15} />} onClick={openAdd}>
              Add zone
            </Button>
          }
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Zone name</th>
                <th>Coordinates</th>
                <th className="num">Radius</th>
                <th className="num">Actions</th>
              </tr>
            </thead>
            <tbody>
              {zones.map((z) => (
                <tr key={z.id}>
                  <td className="cell-strong">{z.name}</td>
                  <td>
                    <a className="map-link mono" href={mapsSearchUrl(z.lat, z.lng)} target="_blank" rel="noreferrer">
                      {z.lat.toFixed(4)}, {z.lng.toFixed(4)} <ExternalLink size={12} />
                    </a>
                  </td>
                  <td className="num">{z.radiusMeters} m</td>
                  <td className="num">
                    <div className="row-actions">
                      <IconButton label="Edit zone" onClick={() => openEdit(z)}>
                        <Edit3 size={16} />
                      </IconButton>
                      <IconButton label="Delete zone" onClick={() => setDeleteTarget(z)}>
                        <Trash2 size={16} className="text-danger" />
                      </IconButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ZoneFormModal
        open={modalOpen}
        zone={editing}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          setModalOpen(false);
          void reload({ silent: true });
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        variant="danger"
        icon="trash"
        title={`Delete zone “${deleteTarget?.name ?? ''}”?`}
        description="It will be removed from the delivery partner dashboard map immediately."
        confirmLabel="Delete zone"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await adminApi.deleteZone(deleteTarget.id);
          await reload({ silent: true });
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </section>
  );
}

interface ZoneFormState {
  name: string;
  lat: string;
  lng: string;
  radiusMeters: string;
}

function ZoneFormModal({
  open,
  zone,
  onClose,
  onSaved,
}: {
  open: boolean;
  zone: Zone | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<ZoneFormState>({
    name: '',
    lat: '17.7413',
    lng: '83.3340',
    radiusMeters: '700',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof ZoneFormState, string>>>({});
  const { busy, run } = useAction();

  useEffect(() => {
    if (open) {
      setForm(
        zone
          ? {
              name: zone.name,
              lat: String(zone.lat),
              lng: String(zone.lng),
              radiusMeters: String(zone.radiusMeters),
            }
          : { name: '', lat: '17.7413', lng: '83.3340', radiusMeters: '700' },
      );
      setErrors({});
    }
  }, [open, zone]);

  const set = <K extends keyof ZoneFormState>(key: K, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Partial<Record<keyof ZoneFormState, string>> = {};
    const lat = Number(form.lat);
    const lng = Number(form.lng);
    const radiusMeters = Number(form.radiusMeters);

    if (form.name.trim().length < 2) errs.name = 'Enter a zone name.';
    if (form.lat.trim() === '' || Number.isNaN(lat) || lat < -90 || lat > 90) errs.lat = 'Valid latitude (-90 to 90).';
    if (form.lng.trim() === '' || Number.isNaN(lng) || lng < -180 || lng > 180) errs.lng = 'Valid longitude (-180 to 180).';
    if (form.radiusMeters.trim() === '' || Number.isNaN(radiusMeters) || radiusMeters < 50) {
      errs.radiusMeters = 'Radius must be at least 50 meters.';
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    const payload: ZoneInput = {
      name: form.name.trim(),
      lat,
      lng,
      radiusMeters: Math.round(radiusMeters),
    };

    const result = await run(
      () => (zone ? adminApi.updateZone(zone.id, payload) : adminApi.createZone(payload)),
      { success: zone ? 'Zone updated' : 'Zone added' },
    );
    if (result) onSaved();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={busy}
      size="sm"
      title={zone ? `Edit ${zone.name}` : 'Add demand zone'}
      subtitle="Highlighted on the delivery partner app map."
      footer={
        <div className="modal__footer-split">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="zone-form" variant="accent" loading={busy}>
            {zone ? 'Save zone' : 'Create zone'}
          </Button>
        </div>
      }
    >
      <form id="zone-form" className="form-grid" onSubmit={submit} noValidate>
        <Field label="Zone name" required error={errors.name} className="form-grid__full">
          <input
            className="input"
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            placeholder="e.g. MVP Colony"
            autoFocus
          />
        </Field>
        <Field label="Latitude" required error={errors.lat}>
          <input
            className="input mono"
            type="number"
            step="any"
            value={form.lat}
            onChange={(e) => set('lat', e.target.value)}
          />
        </Field>
        <Field label="Longitude" required error={errors.lng}>
          <input
            className="input mono"
            type="number"
            step="any"
            value={form.lng}
            onChange={(e) => set('lng', e.target.value)}
          />
        </Field>
        <Field label="Radius (meters)" required error={errors.radiusMeters} className="form-grid__full">
          <input
            className="input"
            type="number"
            min="50"
            step="50"
            value={form.radiusMeters}
            onChange={(e) => set('radiusMeters', e.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}
