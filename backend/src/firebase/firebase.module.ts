import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { randomBytes } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { App, cert, getApps, initializeApp, ServiceAccount } from 'firebase-admin/app';
import { Auth, getAuth } from 'firebase-admin/auth';
import { getMessaging, Messaging } from 'firebase-admin/messaging';
import { getStorage } from 'firebase-admin/storage';
import { appConfig } from '../config/app.config';

/**
 * Optional Firebase Admin SDK integration.
 * When `firebase-service-account.json` (or `FIREBASE_SERVICE_ACCOUNT_JSON`) is present,
 * FCM push notifications, Firebase custom auth tokens, and Firebase Storage are enabled.
 * When absent, the backend runs cleanly on MySQL alone and skips FCM pushes.
 */
@Injectable()
export class FirebaseService {
  private readonly logger = new Logger('Firebase');
  readonly enabled: boolean;
  readonly app: App | null = null;
  readonly auth: Auth | null = null;
  readonly messaging: Messaging | null = null;

  constructor() {
    const account = this.loadServiceAccount();
    if (!account) {
      this.enabled = false;
      this.logger.warn(
        'Firebase service account not configured — running on MySQL without FCM push. Add backend/firebase-service-account.json to enable FCM.',
      );
      return;
    }

    this.app =
      getApps()[0] ||
      initializeApp({
        credential: cert(account as ServiceAccount),
        projectId: account.project_id,
        storageBucket:
          appConfig.firebaseStorageBucket || `${account.project_id}.firebasestorage.app`,
      });
    this.auth = getAuth(this.app);
    this.messaging = getMessaging(this.app);
    this.enabled = true;
    this.logger.log(`Connected to Firebase project ${account.project_id}`);
  }

  bucket() {
    return this.app ? getStorage(this.app).bucket() : null;
  }

  newId(prefix: string): string {
    return `${prefix}_${randomBytes(9).toString('base64url')}`;
  }

  private loadServiceAccount(): { project_id: string; [key: string]: unknown } | null {
    const inline = appConfig.firebaseServiceAccountJson;
    if (inline) return JSON.parse(inline);

    const file = path.resolve(process.cwd(), appConfig.firebaseServiceAccountPath);
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  }
}

@Global()
@Module({
  providers: [FirebaseService],
  exports: [FirebaseService],
})
export class FirebaseModule {}
