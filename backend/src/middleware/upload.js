const multer = require('multer');
const path = require('path');
const fs = require('fs');

const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(__dirname, '../../uploads');

const MAX_FILE_SIZE = (parseInt(process.env.MAX_FILE_SIZE_MB) || 50) * 1024 * 1024;

const ALLOWED_MIME_TYPES = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/msword': 'doc',
  'text/plain': 'txt',
  'application/zip': 'zip',
  'application/x-rar-compressed': 'rar',
};

function storage(subfolder = 'documents') {
  return multer.diskStorage({
    destination: (req, file, cb) => {
      const projectId = req.body.projectId || req.params.projectId || 'misc';
      const dir = path.join(UPLOAD_DIR, subfolder, projectId);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const ext = path.extname(file.originalname);
      cb(null, `${unique}${ext}`);
    },
  });
}

function fileFilter(req, file, cb) {
  if (ALLOWED_MIME_TYPES[file.mimetype]) {
    cb(null, true);
  } else {
    cb(new Error(`File type "${file.mimetype}" is not allowed. Use PDF, DOCX, DOC, TXT, ZIP, or RAR.`), false);
  }
}

const uploadDocument = multer({
  storage: storage('documents'),
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE },
}).single('file');

const uploadPlagiarism = multer({
  storage: storage('plagiarism'),
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE },
}).single('file');

const uploadHistorical = multer({
  storage: storage('historical'),
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE },
}).single('file');

function handleMulterError(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ ok: false, error: `File exceeds the ${process.env.MAX_FILE_SIZE_MB || 50} MB limit.`, code: 'FILE_TOO_LARGE' });
    }
    return res.status(400).json({ ok: false, error: err.message, code: 'UPLOAD_ERROR' });
  }
  if (err) {
    return res.status(400).json({ ok: false, error: err.message, code: 'UPLOAD_ERROR' });
  }
  next();
}

module.exports = { uploadDocument, uploadPlagiarism, uploadHistorical, handleMulterError, UPLOAD_DIR };
