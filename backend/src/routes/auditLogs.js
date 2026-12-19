const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { listAuditLogs } = require('../controllers/auditController');

router.use(authenticate, authorize('sysadmin'));

router.get('/', listAuditLogs);

module.exports = router;
