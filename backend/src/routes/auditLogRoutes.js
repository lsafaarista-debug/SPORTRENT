const express = require('express');
const router = express.Router();
const { getAuditLogs, exportAuditLogs } = require('../controllers/auditLogController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

router.get('/', authenticate, authorizeRoles('admin'), getAuditLogs);
router.get('/export', authenticate, authorizeRoles('admin'), exportAuditLogs);

module.exports = router;
