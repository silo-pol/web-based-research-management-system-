const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  listEvaluations,
  getProjectEvaluations,
  saveAssessment,
  publishResults,
} = require('../controllers/evaluationController');

router.use(authenticate);

router.get('/', listEvaluations);
router.get('/:projectId', getProjectEvaluations);
router.post('/', authorize('advisor', 'examiner'), saveAssessment);
router.post('/:projectId/publish', authorize('admin', 'sysadmin'), publishResults);

module.exports = router;
