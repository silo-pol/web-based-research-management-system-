const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  listProgressReports,
  getProjectProgressReports,
  getProgressReport,
  submitProgressReport,
  reviewProgressReport,
} = require('../controllers/progressController');

router.use(authenticate);

router.get('/', listProgressReports);
router.get('/project/:projectId', getProjectProgressReports);
router.get('/:id', getProgressReport);
router.post('/', authorize('student'), submitProgressReport);
router.patch('/:id/review', authorize('advisor'), reviewProgressReport);

module.exports = router;
