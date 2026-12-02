const ExcelJS = require('exceljs');
const pool = require('../config/database');
const { catatAuditLog } = require('../utils/auditLogger');

const SORT_MAP = {
  terbaru: 'a.waktu DESC, a.id DESC',
  terlama: 'a.waktu ASC, a.id ASC',
};

async function getAuditLogs(req, res) {
  try {
    const search = (req.query.search || '').trim();
    const aksi = req.query.aksi || '';
    const sortKey = req.query.sort || 'terbaru';
    const orderBy = SORT_MAP[sortKey] || SORT_MAP.terbaru;

    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 10)));
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(u.nama LIKE ? OR u.username LIKE ? OR a.keterangan LIKE ? OR b.kode_booking LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (aksi) {
      conditions.push('a.aksi = ?');
      params.push(aksi);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM audit_log a
       JOIN users u ON u.id = a.user_id
       LEFT JOIN booking b ON b.id = a.booking_id
       ${where}`,
      params
    );
    const total = Number(countRows[0].total);

    const [rows] = await pool.query(
      `SELECT a.id, a.user_id, a.aksi, a.booking_id, a.keterangan, a.waktu,
              u.nama AS nama_user, u.username, u.role,
              b.kode_booking
       FROM audit_log a
       JOIN users u ON u.id = a.user_id
       LEFT JOIN booking b ON b.id = a.booking_id
       ${where}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const [[summary]] = await pool.query(
      `SELECT
         SUM(CASE WHEN DATE(a.waktu) = CURDATE() THEN 1 ELSE 0 END) AS log_hari_ini,
         SUM(CASE WHEN a.aksi = 'booking' THEN 1 ELSE 0 END) AS total_booking_log,
         SUM(CASE WHEN u.role = 'petugas' THEN 1 ELSE 0 END) AS aktivitas_petugas,
         SUM(CASE WHEN a.aksi = 'batal' THEN 1 ELSE 0 END) AS total_pembatalan
       FROM audit_log a
       JOIN users u ON u.id = a.user_id`
    );

    return res.json({
      data: rows,
      summary,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('getAuditLogs error:', err);
    return res.status(500).json({ message: 'Gagal memuat audit log.' });
  }
}

async function exportAuditLogs(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT a.id, a.waktu, u.nama AS nama_user, u.role, a.aksi, b.kode_booking, a.keterangan
       FROM audit_log a
       JOIN users u ON u.id = a.user_id
       LEFT JOIN booking b ON b.id = a.booking_id
       ORDER BY a.waktu DESC
       LIMIT 500`
    );

    await catatAuditLog(pool, {
      userId: req.user.id,
      aksi: 'ekspor',
      keterangan: 'Unduh riwayat Audit Log format Excel',
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Audit Log');
    sheet.addRow(['No', 'Waktu', 'Nama Pengguna', 'Role', 'Aktivitas', 'Kode Booking', 'Keterangan Detail']);
    rows.forEach((r, idx) => {
      sheet.addRow([idx + 1, r.waktu, r.nama_user, r.role, r.aksi, r.kode_booking || '-', r.keterangan || '-']);
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Audit-Log-SPORTRENT.xlsx"');
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('exportAuditLogs error:', err);
    return res.status(500).json({ message: 'Gagal mengekspor audit log.' });
  }
}

module.exports = { getAuditLogs, exportAuditLogs };
