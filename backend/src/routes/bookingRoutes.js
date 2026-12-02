const express = require('express');
const router = express.Router();
const {
  previewBiaya,
  createBooking,
  listBookings,
  getBookingById,
  downloadBuktiPdf,
  konfirmasiBayar,
  tandaiSelesai,
  batalkanBooking,
} = require('../controllers/bookingController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

router.post('/hitung', authenticate, authorizeRoles('penyewa', 'petugas'), previewBiaya);
router.post('/', authenticate, authorizeRoles('penyewa', 'petugas'), createBooking);
router.get('/', authenticate, listBookings);
router.get('/:id', authenticate, getBookingById);
router.get('/:id/pdf', authenticate, downloadBuktiPdf);

router.patch('/:id/bayar', authenticate, authorizeRoles('petugas'), konfirmasiBayar);
router.patch('/:id/selesai', authenticate, authorizeRoles('petugas'), tandaiSelesai);
router.patch('/:id/batalkan', authenticate, authorizeRoles('penyewa', 'petugas'), batalkanBooking);

module.exports = router;
