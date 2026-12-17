const path = require('path');

const IMAGE_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function hasPngMagic(buf) {
  return buf.length >= 8 &&
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a;
}

function hasJpegMagic(buf) {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

function hasWebpMagic(buf) {
  return buf.length >= 12 &&
    buf.slice(0, 4).toString('ascii') === 'RIFF' &&
    buf.slice(8, 12).toString('ascii') === 'WEBP';
}

function hasGifMagic(buf) {
  if (buf.length < 6) return false;
  const head = buf.slice(0, 6).toString('ascii');
  return head === 'GIF87a' || head === 'GIF89a';
}

function hasPdfMagic(buf) {
  return buf.length >= 5 && buf.slice(0, 5).toString('ascii') === '%PDF-';
}

function hasZipMagic(buf) {
  return buf.length >= 4 &&
    buf[0] === 0x50 && buf[1] === 0x4b &&
    (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07);
}

function isSafeCsvBuffer(buf) {
  if (buf.includes(0x00)) return false;
  const text = buf.slice(0, 4096).toString('utf8');
  if (/<script|<svg|<html/i.test(text)) return false;
  return true;
}

function containsSvgOrHtml(buf) {
  const sample = buf.slice(0, 1024).toString('utf8');
  return /<svg[\s>]|<!doctype\s+html|<html[\s>]|<script[\s>]/i.test(sample);
}

/**
 * Validates uploaded file extension, declared MIME type, and actual magic bytes.
 * Rejects SVG and mismatched/spoofed file contents.
 */
function validateUploadedFile(file, kind = 'image') {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new Error('Empty or missing file');
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = String(file.mimetype || '').toLowerCase();

  if (ext === '.svg' || mime.includes('svg') || containsSvgOrHtml(file.buffer)) {
    throw new Error('SVG and active HTML/script uploads are not allowed');
  }

  if (kind === 'image') {
    if (!IMAGE_TYPES[ext]) {
      throw new Error('Only PNG, JPEG, WebP, and GIF images are allowed');
    }
    const magicOk =
      (ext === '.png' && hasPngMagic(file.buffer)) ||
      ((ext === '.jpg' || ext === '.jpeg') && hasJpegMagic(file.buffer)) ||
      (ext === '.webp' && hasWebpMagic(file.buffer)) ||
      (ext === '.gif' && hasGifMagic(file.buffer));
    if (!magicOk) {
      throw new Error('File contents do not match the declared image format');
    }
    return { ext, mimeType: IMAGE_TYPES[ext] };
  }

  if (kind === 'pdf') {
    if (ext !== '.pdf' || (mime && mime !== 'application/pdf' && mime !== 'application/octet-stream')) {
      throw new Error('Only PDF files are allowed');
    }
    if (!hasPdfMagic(file.buffer)) {
      throw new Error('Invalid PDF file contents');
    }
    return { ext: '.pdf', mimeType: 'application/pdf' };
  }

  if (kind === 'evidence') {
    if (ext === '.pdf') {
      if (!hasPdfMagic(file.buffer)) throw new Error('Invalid PDF evidence contents');
      return { ext: '.pdf', mimeType: 'application/pdf' };
    }
    if (IMAGE_TYPES[ext]) {
      return validateUploadedFile(file, 'image');
    }
    if (ext === '.xlsx') {
      if (!hasZipMagic(file.buffer)) throw new Error('Invalid XLSX evidence contents');
      return { ext: '.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
    }
    if (ext === '.csv') {
      if (!isSafeCsvBuffer(file.buffer)) throw new Error('Invalid or unsafe CSV evidence contents');
      return { ext: '.csv', mimeType: 'text/csv' };
    }
    throw new Error('Only PDF, PNG, JPEG, WebP, GIF, CSV, or XLSX files are allowed as evidence');
  }

  throw new Error('Unsupported upload kind');
}

module.exports = {
  validateUploadedFile,
  hasPdfMagic,
};
