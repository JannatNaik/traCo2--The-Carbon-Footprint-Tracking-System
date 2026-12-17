const fs = require('fs');
const path = require('path');

const PUBLIC_FOLDERS = new Set(['avatars', 'logos', 'green']);
const PRIVATE_FOLDERS = new Set(['bills', 'evidence']);

function getUploadDir() {
  return path.resolve(process.env.UPLOAD_DIR || './uploads');
}

function isVercelRuntime() {
  return process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
}

function sanitizeSegment(seg) {
  const base = path.basename(String(seg || ''));
  if (!/^[a-zA-Z0-9._-]+$/.test(base)) {
    throw new Error('Invalid filename');
  }
  return base;
}

/**
 * Stores a validated buffer in persistent object storage (Vercel Blob when configured)
 * or local disk (development/testing). Refuses ephemeral local writes on Vercel.
 */
async function storeUploadedFile({ folder, filename, buffer, mimeType }) {
  if (!PUBLIC_FOLDERS.has(folder) && !PRIVATE_FOLDERS.has(folder)) {
    throw new Error(`Invalid storage folder: ${folder}`);
  }
  const safeName = sanitizeSegment(filename);
  const isPublic = PUBLIC_FOLDERS.has(folder);

  // Persistent object storage via Vercel Blob REST API
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const pathname = `${folder}/${safeName}`;
    const res = await fetch(`https://blob.vercel-storage.com/${pathname}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}`,
        'content-type': mimeType || 'application/octet-stream',
        'x-add-random-suffix': '0',
        'x-access': isPublic ? 'public' : 'public',
      },
      body: buffer,
    });
    if (!res.ok) {
      throw new Error(`Object storage upload failed with status ${res.status}`);
    }
    const blob = await res.json();
    return {
      provider: 'vercel_blob',
      folder,
      filename: safeName,
      blob_url: blob.url,
      public_url: isPublic ? blob.url : null,
    };
  }

  if (isVercelRuntime()) {
    const err = new Error('Persistent object storage (BLOB_READ_WRITE_TOKEN) is not configured for production uploads');
    err.statusCode = 503;
    throw err;
  }

  // Local disk storage (development & test environments)
  const dir = path.join(getUploadDir(), folder);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const fullPath = path.join(dir, safeName);
  fs.writeFileSync(fullPath, buffer);

  return {
    provider: 'local',
    folder,
    filename: safeName,
    local_path: fullPath,
    public_url: isPublic ? `/api/files/public/${folder}/${safeName}` : null,
  };
}

async function loadStoredFile({ folder, filename, blob_url }) {
  if (!PUBLIC_FOLDERS.has(folder) && !PRIVATE_FOLDERS.has(folder)) {
    return null;
  }
  const safeName = sanitizeSegment(filename);

  if (blob_url) {
    const headers = {};
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      headers.Authorization = `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}`;
    }
    const res = await fetch(blob_url, { headers });
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return {
      buffer: Buffer.from(arr),
      contentType: res.headers.get('content-type') || 'application/octet-stream',
    };
  }

  const fullPath = path.join(getUploadDir(), folder, safeName);
  if (!fs.existsSync(fullPath)) return null;
  return {
    buffer: fs.readFileSync(fullPath),
    contentType: null,
  };
}

module.exports = {
  PUBLIC_FOLDERS,
  PRIVATE_FOLDERS,
  sanitizeSegment,
  storeUploadedFile,
  loadStoredFile,
};
