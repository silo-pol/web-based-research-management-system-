const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  listMeetings,
  recordMeeting,
  sendGroupMeetingAlert,
  saveGroupAttendance,
  getProjectMeetings,
} = require('../controllers/meetingController');

router.use(authenticate);

router.get('/', listMeetings);
router.post('/', authorize('student', 'advisor'), recordMeeting);
router.post('/group-alert', authorize('advisor', 'examiner'), sendGroupMeetingAlert);
router.patch('/:meetingId/attendance', authorize('advisor', 'examiner'), saveGroupAttendance);
router.get('/project/:projectId', getProjectMeetings);

module.exports = router;
