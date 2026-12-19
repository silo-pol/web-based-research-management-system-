const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const {
  listUsers,
  listStudents,
  createUser,
  getUser,
  updateUser,
  deleteUser,
  getUserProjects,
  updateUserStatus,
} = require('../controllers/userController');

router.use(authenticate);

router.get('/', authorize('admin', 'sysadmin'), listUsers);
router.get('/students', listStudents);
router.post('/', authorize('sysadmin'), createUser);
router.get('/:id', getUser);
router.patch('/:id', updateUser);
router.delete('/:id', authorize('sysadmin'), deleteUser);
router.get('/:id/projects', getUserProjects);
router.patch('/:id/status', authorize('admin', 'sysadmin'), updateUserStatus);

module.exports = router;
