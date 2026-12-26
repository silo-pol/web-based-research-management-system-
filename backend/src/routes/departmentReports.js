const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  listDepartmentReports,
  getDepartmentReport,
  createDepartmentReport,
  replyToDepartmentReport,
  updateDepartmentReportStatus,
} = require('../controllers/departmentReportController');

router.use(authenticate);

// Students have no access to this channel at all.
router.get('/', authorize('advisor', 'examiner', 'admin', 'sysadmin'), listDepartmentReports);
router.post('/', authorize('advisor', 'examiner'), createDepartmentReport);
router.get('/:id', authorize('advisor', 'examiner', 'admin', 'sysadmin'), getDepartmentReport);
router.post('/:id/replies', authorize('advisor', 'examiner', 'admin', 'sysadmin'), replyToDepartmentReport);
router.patch('/:id/status', authorize('admin', 'sysadmin'), updateDepartmentReportStatus);

module.exports = router;
