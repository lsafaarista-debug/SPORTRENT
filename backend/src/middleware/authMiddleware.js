const jwt = require('jsonwebtoken');
const pool = require('../config/database');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) {
      return res.status(401).json({ message: 'Token autentikasi tidak ditemukan. Silakan login kembali.' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const [rows] = await pool.query(
      'SELECT id, nama, username, role, no_hp, status FROM users WHERE id = ? LIMIT 1',
      [decoded.id]
    );

    if (!rows.length) {
      return res.status(401).json({ message: 'Akun tidak ditemukan.' });
    }

    if (rows[0].status !== 'aktif') {
      return res.status(403).json({ message: 'Akun Anda berstatus nonaktif. Hubungi administrator.' });
    }

    req.user = rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Sesi login tidak valid atau telah berakhir.' });
  }
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: 'Akses ditolak. Anda tidak memiliki hak akses untuk fitur ini.',
      });
    }
    next();
  };
}

module.exports = { authenticate, authorizeRoles };
