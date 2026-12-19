const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  getOverview,
  getProjectsReport,
  getAdvisorsReport,
  getStudentsReport,
  recordReportActivity,
} = require('../controllers/reportController');

router.use(authenticate, authorize('admin', 'sysadmin'));

router.get('/overview', getOverview);
router.get('/projects', getProjectsReport);
router.get('/advisors', getAdvisorsReport);
router.get('/students', getStudentsReport);
router.post('/activity', recordReportActivity);

module.exports = router;
