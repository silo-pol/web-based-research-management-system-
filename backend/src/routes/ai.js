const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const aiController = require('../controllers/aiController');

router.post('/check-title', authenticate, aiController.checkTitle);
router.post('/suggest-titles', authenticate, aiController.suggestTitles);
router.post('/chat', authenticate, aiController.chat);
router.get('/chat/:conversationId', authenticate, aiController.getConversation);
router.get('/conversations', authenticate, aiController.listConversations);

module.exports = router;
