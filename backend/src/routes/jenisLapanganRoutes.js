const express = require('express');
const router = express.Router();
const { getAllJenis, createJenis, updateJenis, deleteJenis } = require('../controllers/jenisLapanganController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

router.get('/', authenticate, getAllJenis);
router.post('/', authenticate, authorizeRoles('admin'), createJenis);
router.put('/:id', authenticate, authorizeRoles('admin'), updateJenis);
router.delete('/:id', authenticate, authorizeRoles('admin'), deleteJenis);

module.exports = router;
