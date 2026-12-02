const express = require('express');
const router = express.Router();
const {
  getAllLapangan,
  getLapanganById,
  getJadwalHarian,
  getJadwalMingguan,
  createLapangan,
  updateLapangan,
  deleteLapangan,
} = require('../controllers/lapanganController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');
const { uploadFieldImage } = require('../middleware/uploadMiddleware');

router.get('/', authenticate, getAllLapangan);
router.get('/:id', authenticate, getLapanganById);
router.get('/:id/jadwal', authenticate, getJadwalHarian);
router.get('/:id/jadwal-mingguan', authenticate, getJadwalMingguan);

router.post('/', authenticate, authorizeRoles('admin'), uploadFieldImage.single('gambar'), createLapangan);
router.put('/:id', authenticate, authorizeRoles('admin'), uploadFieldImage.single('gambar'), updateLapangan);
router.delete('/:id', authenticate, authorizeRoles('admin'), deleteLapangan);

module.exports = router;
