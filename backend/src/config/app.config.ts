function required(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(
      `Missing required environment variable ${name}. Copy backend/.env.example to backend/.env and fill it in.`,
    );
  }
  return value.trim();
}

function optional(name: string, fallback = ''): string {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : fallback;
}

export const appConfig = {
  get port(): number {
    return Number(optional('PORT', '3000'));
  },
  get baseUrl(): string {
    return optional('BASE_URL', `http://localhost:${this.port}`);
  },
  get corsOrigins(): string[] | boolean {
    const raw = optional('CORS_ORIGINS');
    return raw ? raw.split(',').map((o) => o.trim()) : true;
  },
  get db() {
    return {
      host: optional('DB_HOST', '127.0.0.1'),
      port: Number(optional('DB_PORT', '3306')),
      username: optional('DB_USERNAME', 'root'),
      password: optional('DB_PASSWORD', ''),
      database: optional('DB_DATABASE', 'lunch_box'),
      synchronize: optional('DB_SYNCHRONIZE', 'true').toLowerCase() === 'true',
      logging: optional('DB_LOGGING', 'false').toLowerCase() === 'true',
    };
  },
  get jwtSecret(): string {
    return required('JWT_SECRET');
  },
  get jwtAccessExpires(): string {
    return optional('JWT_ACCESS_EXPIRES', '1d');
  },
  get jwtRefreshExpires(): string {
    return optional('JWT_REFRESH_EXPIRES', '30d');
  },
  get adminEmail(): string {
    return required('ADMIN_EMAIL');
  },
  get adminPassword(): string {
    return required('ADMIN_PASSWORD');
  },
  get adminName(): string {
    return optional('ADMIN_NAME', 'Lunch Box Vizag Admin');
  },
  get otpProvider(): string {
    return optional('OTP_PROVIDER', 'static');
  },
  get otpStaticCode(): string {
    return required('OTP_STATIC_CODE');
  },
  get otpExpirySeconds(): number {
    return Number(optional('OTP_EXPIRY_SECONDS', '300'));
  },
  get firebaseServiceAccountPath(): string {
    return optional('FIREBASE_SERVICE_ACCOUNT_PATH', 'firebase-service-account.json');
  },
  get firebaseServiceAccountJson(): string {
    return optional('FIREBASE_SERVICE_ACCOUNT_JSON');
  },
  get firebaseStorageBucket(): string {
    return optional('FIREBASE_STORAGE_BUCKET');
  },
  get googleMapsApiKey(): string {
    return optional('GOOGLE_MAPS_API_KEY');
  },
  get mapsBias(): { lat: number; lng: number; radiusMeters: number } {
    return {
      lat: Number(optional('MAPS_BIAS_LAT', '17.7231')),
      lng: Number(optional('MAPS_BIAS_LNG', '83.3013')),
      radiusMeters: Number(optional('MAPS_BIAS_RADIUS_METERS', '40000')),
    };
  },
};
