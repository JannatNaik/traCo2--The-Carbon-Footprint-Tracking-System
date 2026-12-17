const multer = require('multer');
const path = require('path');

const storage = multer.memoryStorage();

const imageExtensionFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = String(file.mimetype || '').toLowerCase();
  if (ext === '.svg' || mime.includes('svg')) {
    return cb(new Error('SVG uploads are not allowed'), false);
  }
  if (!['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext) || !mime.startsWith('image/')) {
    return cb(new Error('Only PNG, JPEG, WebP, or GIF image files allowed'), false);
  }
  cb(null, true);
};

const pdfFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ext !== '.pdf' || file.mimetype !== 'application/pdf') {
    return cb(new Error('Only PDF files allowed'), false);
  }
  cb(null, true);
};

const evidenceFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = String(file.mimetype || '').toLowerCase();
  if (ext === '.svg' || mime.includes('svg')) {
    return cb(new Error('SVG uploads are not allowed'), false);
  }
  const allowedMimes = [
    'application/pdf',
    'text/csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
  ];
  const allowedExts = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.csv', '.xlsx'];
  if (allowedExts.includes(ext) && (mime.startsWith('image/') || allowedMimes.includes(mime))) {
    return cb(null, true);
  }
  cb(new Error('Only PDF, PNG, JPEG, WebP, GIF, CSV, or XLSX files allowed as evidence'), false);
};

const uploadAvatar = multer({ storage, fileFilter: imageExtensionFilter, limits: { fileSize: 2 * 1024 * 1024 } });
const uploadBill = multer({ storage, fileFilter: pdfFilter, limits: { fileSize: 10 * 1024 * 1024 } });
const uploadLogo = multer({ storage, fileFilter: imageExtensionFilter, limits: { fileSize: 2 * 1024 * 1024 } });
const uploadProjectEvidence = multer({ storage, fileFilter: evidenceFilter, limits: { fileSize: 10 * 1024 * 1024 } });
const uploadGreenImage = multer({ storage, fileFilter: imageExtensionFilter, limits: { fileSize: 5 * 1024 * 1024 } });
const uploadRegistration = multer({
  storage,
  fileFilter: imageExtensionFilter,
  limits: { fileSize: 2 * 1024 * 1024 },
}).fields([
  { name: 'profilePicture', maxCount: 1 },
  { name: 'companyLogo', maxCount: 1 },
]);

module.exports = {
  uploadAvatar,
  uploadBill,
  uploadLogo,
  uploadRegistration,
  uploadProjectEvidence,
  uploadGreenImage,
};
