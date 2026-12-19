const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const {
  listRooms,
  getUnreadCount,
  getMessages,
  sendMessage,
  markChannelRead,
  getChatPreferences,
  toggleChatPin,
  hideGroupChat,
} = require('../controllers/messageController');

router.use(authenticate);

router.get('/', listRooms);
router.get('/unread-count', getUnreadCount);
router.get('/preferences', getChatPreferences);
router.post('/:projectId/:channel/pin', toggleChatPin);
router.post('/:projectId/:channel/hide', hideGroupChat);
router.get('/:projectId/:channel', getMessages);
router.post('/:projectId/:channel', sendMessage);
router.patch('/:projectId/:channel/read', markChannelRead);

module.exports = router;
