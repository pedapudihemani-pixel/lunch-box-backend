import { Global, Injectable, Module } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { appConfig } from '../config/app.config';
import { FirebaseService } from '../firebase/firebase.module';
import { AppException } from '../common/exceptions/app.exception';

const ALLOWED_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const AVATAR_UPLOAD_OPTIONS = { limits: { fileSize: 5 * 1024 * 1024 } };

@Injectable()
export class StorageService {
  constructor(private readonly firebase: FirebaseService) {}

  async uploadAvatar(
    folder: 'customers' | 'partners',
    ownerId: string,
    file: Express.Multer.File | undefined,
  ): Promise<string> {
    if (!file) {
      throw new AppException('Please choose a photo to upload', 'VALIDATION_ERROR');
    }
    const ext = ALLOWED_TYPES[file.mimetype];
    if (!ext) {
      throw new AppException('Only JPG, PNG or WEBP images are allowed', 'VALIDATION_ERROR');
    }

    const fileName = `${ownerId}_${Date.now()}.${ext}`;
    const bucket = this.firebase.bucket();
    if (bucket) {
      const objectPath = `avatars/${folder}/${fileName}`;
      const token = randomUUID();
      await bucket.file(objectPath).save(file.buffer, {
        contentType: file.mimetype,
        resumable: false,
        metadata: { metadata: { firebaseStorageDownloadTokens: token } },
      });
      return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(
        objectPath,
      )}?alt=media&token=${token}`;
    }

    const dir = path.join(process.cwd(), 'uploads', 'avatars', folder);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, fileName), file.buffer);
    return `${appConfig.baseUrl}/uploads/avatars/${folder}/${fileName}`;
  }
}

@Global()
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
