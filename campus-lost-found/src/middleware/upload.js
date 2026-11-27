const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const ApiError = require('../utils/ApiError');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'public', 'uploads');
const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const MAX_BYTES = 2 * 1024 * 1024;

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    // Never trust the client filename: build our own from random bytes.
    const ext = ALLOWED[file.mimetype] || '.img';
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

function fileFilter(req, file, cb) {
  if (!ALLOWED[file.mimetype]) {
    return cb(ApiError.badRequest('Only JPEG, PNG or WebP images are allowed.', [
      { field: 'image', message: 'Only JPEG, PNG or WebP images are allowed.' },
    ]));
  }
  return cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_BYTES, files: 1 },
});

/** Single optional photo field named "image". */
const uploadImage = upload.single('image');

/** Wraps multer so its errors become our standard JSON error shape. */
function handleUpload(req, res, next) {
  uploadImage(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return next(
        new ApiError(400, 'FILE_TOO_LARGE', 'Image must be 2 MB or smaller.', [
          { field: 'image', message: 'Image must be 2 MB or smaller.' },
        ])
      );
    }
    return next(error);
  });
}

module.exports = { handleUpload, MAX_BYTES };
