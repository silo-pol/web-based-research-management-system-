const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  listProposals,
  getProposal,
  submitProposal,
  reviewProposal,
  getProposalFeedback,
} = require('../controllers/proposalController');

router.use(authenticate);

router.get('/', listProposals);
router.get('/:id', getProposal);
router.post('/', authorize('student'), submitProposal);
router.patch('/:id/review', authorize('advisor'), reviewProposal);
router.get('/:id/feedback', getProposalFeedback);

module.exports = router;
