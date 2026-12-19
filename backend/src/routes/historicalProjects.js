const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { uploadHistorical, handleMulterError } = require('../middleware/upload');
const {
  listHistoricalProjects,
  saveHistoricalProject,
  importHistoricalProjects,
  uploadHistoricalDocument,
  downloadHistoricalDocument,
} = require('../controllers/historicalProjectController');

router.use(authenticate);

router.get('/', listHistoricalProjects);
router.post('/', authorize('sysadmin'), saveHistoricalProject);
router.post('/import', authorize('sysadmin'), importHistoricalProjects);
router.patch('/:id', authorize('sysadmin'), saveHistoricalProject);
router.post('/:id/document', authorize('sysadmin'), uploadHistorical, handleMulterError, uploadHistoricalDocument);
router.get('/:id/document', downloadHistoricalDocument);

module.exports = router;
