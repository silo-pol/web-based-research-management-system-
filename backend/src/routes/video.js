const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const videoController = require('../controllers/videoController');

router.post(
  '/rooms',
  authenticate,
  authorize('advisor', 'examiner', 'admin', 'sysadmin'),
  videoController.createRoom,
);

router.get('/rooms/project/:projectId', authenticate, videoController.getProjectRooms);
router.get('/rooms/:id', authenticate, videoController.getRoom);
router.post('/rooms/:id/join', authenticate, videoController.joinRoom);
router.patch(
  '/rooms/:id/end',
  authenticate,
  authorize('advisor', 'admin', 'sysadmin'),
  videoController.endRoom,
);

module.exports = router;
