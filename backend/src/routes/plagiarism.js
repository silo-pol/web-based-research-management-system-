const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { uploadPlagiarism, handleMulterError } = require('../middleware/upload');
const plagiarismController = require('../controllers/plagiarismController');

router.post(
  '/analyze',
  authenticate,
  authorize('advisor', 'examiner', 'admin', 'sysadmin'),
  uploadPlagiarism,
  handleMulterError,
  plagiarismController.analyze,
);

router.get('/project/:projectId', authenticate, plagiarismController.listByProject);
router.get('/reports/:id', authenticate, plagiarismController.getReport);

router.patch(
  '/reports/:id/review',
  authenticate,
  authorize('advisor', 'examiner'),
  plagiarismController.reviewReport,
);

module.exports = router;
