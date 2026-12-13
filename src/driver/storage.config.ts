import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { randomUUID } from 'crypto';
import { mkdirSync } from 'fs';

export const UPLOADS_DIR = join(process.cwd(), 'uploads');
export const UPLOADS_URL_PREFIX = '/uploads';

mkdirSync(UPLOADS_DIR, { recursive: true });

export const driverUploadStorage = diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = extname(file.originalname || '').toLowerCase() || '.bin';
    cb(null, `${randomUUID()}${ext}`);
  },
});

export const toPublicUrl = (
  file?: Express.Multer.File | null,
): string | null => (file ? `${UPLOADS_URL_PREFIX}/${file.filename}` : null);
