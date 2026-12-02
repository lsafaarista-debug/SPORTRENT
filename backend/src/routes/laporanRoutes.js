const express = require('express');
const router = express.Router();
const {
  getDashboardAdmin,
  getRekapPendapatan,
  exportRekapExcel,
  exportRekapPdf,
} = require('../controllers/laporanController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

router.get('/dashboard', authenticate, authorizeRoles('admin'), getDashboardAdmin);
router.get('/pendapatan', authenticate, authorizeRoles('admin'), getRekapPendapatan);
router.get('/export/excel', authenticate, authorizeRoles('admin'), exportRekapExcel);
router.get('/export/pdf', authenticate, authorizeRoles('admin'), exportRekapPdf);

module.exports = router;
