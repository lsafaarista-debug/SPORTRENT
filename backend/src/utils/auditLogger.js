const pool = require('../config/database');

async function catatAuditLog(connOrPool, { userId, aksi, bookingId = null, keterangan = null }) {
  const executor = connOrPool || pool;
  await executor.query(
    'INSERT INTO audit_log (user_id, aksi, booking_id, keterangan) VALUES (?, ?, ?, ?)',
    [userId, aksi, bookingId, keterangan]
  );
}

module.exports = { catatAuditLog };
