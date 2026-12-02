const express = require('express');
const router = express.Router();
const {
  getAllUsers,
  getDaftarPenyewa,
  createUser,
  updateUser,
  deleteUser,
} = require('../controllers/userController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

router.get('/penyewa', authenticate, authorizeRoles('petugas', 'admin'), getDaftarPenyewa);
router.get('/', authenticate, authorizeRoles('admin'), getAllUsers);
router.post('/', authenticate, authorizeRoles('admin'), createUser);
router.put('/:id', authenticate, authorizeRoles('admin'), updateUser);
router.delete('/:id', authenticate, authorizeRoles('admin'), deleteUser);

module.exports = router;
