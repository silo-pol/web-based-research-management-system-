const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  listProjects,
  getProject,
  assignAdvisor,
  assignExaminer,
  finalSubmit,
  updateGroup,
  forwardAdjustments,
  getProjectStats,
} = require('../controllers/projectController');

router.use(authenticate);

router.get('/', listProjects);
router.get('/:id', getProject);
router.patch('/:id/assign-advisor', authorize('admin'), assignAdvisor);
router.patch('/:id/assign-examiner', authorize('admin'), assignExaminer);
router.post('/:id/final-submit', authorize('student'), finalSubmit);
router.patch('/:id/update-group', authorize('student'), updateGroup);
router.patch('/:id/forward-adjustments', authorize('advisor'), forwardAdjustments);
router.get('/:id/stats', getProjectStats);

module.exports = router;
