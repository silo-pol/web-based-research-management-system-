const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { listTitles, submitTitle, reviewTitle } = require('../controllers/titleController');

router.use(authenticate);

router.get('/', listTitles);
router.post('/', authorize('student'), submitTitle);
router.patch('/:id/review', authorize('admin'), reviewTitle);

module.exports = router;
