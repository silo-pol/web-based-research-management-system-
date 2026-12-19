const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { getSettings, updateSettings } = require('../controllers/settingsController');

router.use(authenticate);

router.get('/', getSettings);
router.patch('/', authorize('sysadmin'), updateSettings);

module.exports = router;
