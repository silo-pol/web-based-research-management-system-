const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  listRooms,
  getUnreadCount,
  getMessages,
  sendMessage,
  markChannelRead,
  getChatPreferences,
  toggleChatPin,
  hideGroupChat,
  getClearChatsPreview,
  exportChatArchive,
  clearGroupChats,
} = require('../controllers/messageController');

router.use(authenticate);

// System-admin-only manual end-of-semester chat clearing. Declared before the
// /:projectId/:channel routes so "admin" is never treated as a project id.
router.get('/admin/clear-preview', authorize('sysadmin'), getClearChatsPreview);
router.get('/admin/archive', authorize('sysadmin'), exportChatArchive);
router.post('/admin/clear', authorize('sysadmin'), clearGroupChats);

router.get('/', listRooms);
router.get('/unread-count', getUnreadCount);
router.get('/preferences', getChatPreferences);
router.post('/:projectId/:channel/pin', toggleChatPin);
// Kept for compatibility, but the controller now always returns 403:
// advisors/examiners can no longer delete or hide group chats.
router.post('/:projectId/:channel/hide', hideGroupChat);
router.get('/:projectId/:channel', getMessages);
router.post('/:projectId/:channel', sendMessage);
router.patch('/:projectId/:channel/read', markChannelRead);

module.exports = router;
