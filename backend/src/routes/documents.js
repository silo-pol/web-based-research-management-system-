const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { uploadDocument, handleMulterError } = require('../middleware/upload');
const documentController = require('../controllers/documentController');

router.get('/', authenticate, documentController.list);
router.post('/upload', authenticate, uploadDocument, handleMulterError, documentController.upload);
router.get('/project/:projectId', authenticate, documentController.listByProject);
router.get('/:id/download', authenticate, documentController.download);
router.get('/:id', authenticate, documentController.getById);
router.delete('/:id', authenticate, documentController.remove);

module.exports = router;
