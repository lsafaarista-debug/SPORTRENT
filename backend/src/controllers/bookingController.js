const PDFDocument = require('pdfkit');
const pool = require('../config/database');
const { catatAuditLog } = require('../utils/auditLogger');
const {
  getTodayDateString,
  hitungBiayaBooking,
  cekJadwalBentrok,
} = require('../utils/bookingHelper');

const SORT_MAP = {
  terbaru: 'b.created_at DESC, b.id DESC',
  terlama: 'b.created_at ASC, b.id ASC',
  tanggal_desc: 'b.tanggal DESC, b.jam_mulai DESC',
  tanggal_asc: 'b.tanggal ASC, b.jam_mulai ASC',
  biaya_desc: 'b.total_biaya DESC',
  biaya_asc: 'b.total_biaya ASC',
};

function formatRupiah(amount) {
  return `Rp ${Number(amount || 0).toLocaleString('id-ID')}`;
}

async function previewBiaya(req, res) {
  try {
    const { lapangan_id, tanggal, jam_mulai, jam_selesai } = req.body;
    if (!lapangan_id || !tanggal || !jam_mulai || !jam_selesai) {
      return res.status(400).json({ message: 'Lengkapi lapangan, tanggal, jam mulai, dan jam selesai.' });
    }

    const [fields] = await pool.query('SELECT * FROM lapangan WHERE id = ? LIMIT 1', [lapangan_id]);
    if (!fields.length) {
      return res.status(404).json({ message: 'Lapangan tidak ditemukan.' });
    }

    const lapangan = fields[0];
    if (lapangan.status !== 'tersedia') {
      return res.status(400).json({
        message: `Lapangan sedang berstatus "${lapangan.status}" dan tidak dapat dibooking.`,
      });
    }

    const hasil = await hitungBiayaBooking(pool, lapangan, tanggal, jam_mulai, jam_selesai);
    const conflicts = await cekJadwalBentrok(
      pool,
      lapangan.id,
      tanggal,
      hasil.jamMulaiFormatted,
      hasil.jamSelesaiFormatted
    );

    return res.json({
      ...hasil,
      bentrok: conflicts.length > 0,
      konflik: conflicts,
    });
  } catch (err) {
    if (err && err.status) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error('previewBiaya error:', err);
    return res.status(500).json({ message: 'Gagal menghitung estimasi biaya booking.' });
  }
}

async function createBooking(req, res) {
  const conn = await pool.getConnection();
  try {
    const { lapangan_id, tanggal, jam_mulai, jam_selesai, penyewa_id } = req.body;

    if (!lapangan_id || !tanggal || !jam_mulai || !jam_selesai) {
      return res.status(400).json({ message: 'Lapangan, tanggal, jam mulai, dan jam selesai wajib diisi.' });
    }

    const todayStr = getTodayDateString();
    if (tanggal < todayStr) {
      return res.status(400).json({ message: 'Tanggal booking tidak boleh di masa lalu.' });
    }

    let targetUserId = req.user.id;
    let dibuatOleh = req.user.id;

    if (req.user.role === 'petugas') {
      if (!penyewa_id) {
        return res.status(400).json({ message: 'Petugas wajib memilih akun penyewa.' });
      }
      const [penyewaRows] = await conn.query(
        "SELECT id, nama, role, status FROM users WHERE id = ? AND role = 'penyewa' LIMIT 1",
        [penyewa_id]
      );
      if (!penyewaRows.length || penyewaRows[0].status !== 'aktif') {
        return res.status(400).json({ message: 'Akun penyewa tidak valid atau nonaktif.' });
      }
      targetUserId = penyewaRows[0].id;
    }

    await conn.beginTransaction();

    const [fields] = await conn.query('SELECT * FROM lapangan WHERE id = ? LIMIT 1 FOR UPDATE', [lapangan_id]);
    if (!fields.length) {
      await conn.rollback();
      return res.status(404).json({ message: 'Lapangan tidak ditemukan.' });
    }

    const lapangan = fields[0];
    if (lapangan.status !== 'tersedia') {
      await conn.rollback();
      return res.status(400).json({
        message: `Booking ditolak: Lapangan ${lapangan.nama} sedang berstatus ${lapangan.status}.`,
      });
    }

    const kalkulasi = await hitungBiayaBooking(conn, lapangan, tanggal, jam_mulai, jam_selesai);

    const conflicts = await cekJadwalBentrok(
      conn,
      lapangan.id,
      tanggal,
      kalkulasi.jamMulaiFormatted,
      kalkulasi.jamSelesaiFormatted
    );

    if (conflicts.length > 0) {
      await conn.rollback();
      const c = conflicts[0];
      return res.status(409).json({
        message: `Jadwal bentrok! ${lapangan.nama} pada ${tanggal} pukul ${c.jam_mulai.slice(0, 5)}-${c.jam_selesai.slice(0, 5)} sudah dibooking (${c.kode_booking}).`,
      });
    }

    const tempKode = `TMP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const [insertRes] = await conn.query(
      `INSERT INTO booking
       (kode_booking, user_id, lapangan_id, tanggal, jam_mulai, jam_selesai, durasi_jam, total_biaya, status, dibuat_oleh)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'menunggu_pembayaran', ?)`,
      [
        tempKode,
        targetUserId,
        lapangan.id,
        tanggal,
        kalkulasi.jamMulaiFormatted,
        kalkulasi.jamSelesaiFormatted,
        kalkulasi.durasiJam,
        kalkulasi.totalBiaya,
        dibuatOleh,
      ]
    );

    const bookingId = insertRes.insertId;
    const kodeBooking = `#BK-${String(bookingId).padStart(3, '0')}`;
    await conn.query('UPDATE booking SET kode_booking = ? WHERE id = ?', [kodeBooking, bookingId]);

    const ketRole = req.user.role === 'petugas' ? ' (oleh Petugas)' : '';
    await catatAuditLog(conn, {
      userId: req.user.id,
      aksi: 'booking',
      bookingId,
      keterangan: `Reservasi ${kodeBooking} - ${lapangan.nama} tgl ${tanggal} ${jam_mulai.slice(0, 5)}-${jam_selesai.slice(0, 5)}${ketRole}`,
    });

    await conn.commit();

    return res.status(201).json({
      message: `Booking ${kodeBooking} berhasil dibuat!`,
      data: {
        id: bookingId,
        kode_booking: kodeBooking,
        lapangan_id: lapangan.id,
        tanggal,
        jam_mulai: kalkulasi.jamMulaiFormatted,
        jam_selesai: kalkulasi.jamSelesaiFormatted,
        durasi_jam: kalkulasi.durasiJam,
        total_biaya: kalkulasi.totalBiaya,
        status: 'menunggu_pembayaran',
      },
    });
  } catch (err) {
    await conn.rollback();
    if (err && err.status) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error('createBooking error:', err);
    return res.status(500).json({ message: 'Gagal menyimpan booking.' });
  } finally {
    conn.release();
  }
}

async function listBookings(req, res) {
  try {
    const search = (req.query.search || '').trim();
    const status = req.query.status || '';
    const lapanganId = req.query.lapangan_id || '';
    const sortKey = req.query.sort || 'terbaru';
    const orderBy = SORT_MAP[sortKey] || SORT_MAP.terbaru;

    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 10)));
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (req.user.role === 'penyewa') {
      conditions.push('b.user_id = ?');
      params.push(req.user.id);
    }

    if (search) {
      conditions.push('(b.kode_booking LIKE ? OR u.nama LIKE ? OR l.nama LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (status) {
      conditions.push('b.status = ?');
      params.push(status);
    }
    if (lapanganId) {
      conditions.push('b.lapangan_id = ?');
      params.push(lapanganId);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM booking b
       JOIN users u ON u.id = b.user_id
       JOIN lapangan l ON l.id = b.lapangan_id
       ${where}`,
      params
    );
    const total = Number(countRows[0].total);

    const [rows] = await pool.query(
      `SELECT b.*,
              u.nama AS nama_penyewa, u.username AS username_penyewa, u.no_hp AS no_hp_penyewa,
              l.nama AS nama_lapangan, jl.nama AS nama_jenis,
              p.nama AS nama_pembuat
       FROM booking b
       JOIN users u ON u.id = b.user_id
       JOIN lapangan l ON l.id = b.lapangan_id
       JOIN jenis_lapangan jl ON jl.id = l.jenis_id
       LEFT JOIN users p ON p.id = b.dibuat_oleh
       ${where}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return res.json({
      data: rows,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('listBookings error:', err);
    return res.status(500).json({ message: 'Gagal memuat daftar booking.' });
  }
}

async function getBookingById(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT b.*,
              u.nama AS nama_penyewa, u.username AS username_penyewa, u.no_hp AS no_hp_penyewa,
              l.nama AS nama_lapangan, l.gambar AS gambar_lapangan, l.jam_mulai_lampu,
              jl.nama AS nama_jenis,
              p.nama AS nama_pembuat
       FROM booking b
       JOIN users u ON u.id = b.user_id
       JOIN lapangan l ON l.id = b.lapangan_id
       JOIN jenis_lapangan jl ON jl.id = l.jenis_id
       LEFT JOIN users p ON p.id = b.dibuat_oleh
       WHERE b.id = ? LIMIT 1`,
      [req.params.id]
    );

    if (!rows.length) {
      return res.status(404).json({ message: 'Data booking tidak ditemukan.' });
    }

    const booking = rows[0];
    if (req.user.role === 'penyewa' && booking.user_id !== req.user.id) {
      return res.status(403).json({ message: 'Anda tidak berhak mengakses bukti booking pengguna lain.' });
    }

    return res.json({ data: booking });
  } catch (err) {
    console.error('getBookingById error:', err);
    return res.status(500).json({ message: 'Gagal memuat detail booking.' });
  }
}

async function downloadBuktiPdf(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT b.*,
              u.nama AS nama_penyewa, u.no_hp AS no_hp_penyewa,
              l.nama AS nama_lapangan, jl.nama AS nama_jenis
       FROM booking b
       JOIN users u ON u.id = b.user_id
       JOIN lapangan l ON l.id = b.lapangan_id
       JOIN jenis_lapangan jl ON jl.id = l.jenis_id
       WHERE b.id = ? LIMIT 1`,
      [req.params.id]
    );

    if (!rows.length) {
      return res.status(404).json({ message: 'Booking tidak ditemukan.' });
    }

    const b = rows[0];
    if (req.user.role === 'penyewa' && b.user_id !== req.user.id) {
      return res.status(403).json({ message: 'Akses ditolak.' });
    }

    const doc = new PDFDocument({ size: 'A5', margin: 36 });
    const filename = `Bukti-Booking-${b.kode_booking.replace('#', '')}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    doc.pipe(res);

    doc.rect(0, 0, doc.page.width, 76).fill('#006B44');
    doc.fillColor('#FFFFFF').fontSize(18).font('Helvetica-Bold').text('SPORTRENT', 36, 22);
    doc.fontSize(9).font('Helvetica').text('SISTEM PENYEWAAN LAPANGAN OLAHRAGA', 36, 44);
    doc.fontSize(11).font('Helvetica-Bold').text('BUKTI BOOKING', 36, 26, { align: 'right', width: doc.page.width - 72 });

    doc.fillColor('#0F172A').moveDown(3);
    doc.fontSize(13).font('Helvetica-Bold').text(`Kode Booking: ${b.kode_booking}`, 36, 98);

    const statusLabel = {
      menunggu_pembayaran: 'MENUNGGU PEMBAYARAN',
      dibayar: 'DIBAYAR (LUNAS)',
      selesai: 'SELESAI',
      dibatalkan: 'DIBATALKAN',
    }[b.status] || b.status;

    doc.fontSize(10).font('Helvetica').fillColor('#475569').text(`Tanggal Cetak: ${new Date().toLocaleString('id-ID')}`, 36, 118);

    doc.moveTo(36, 140).lineTo(doc.page.width - 36, 140).strokeColor('#E2E8F0').stroke();

    const details = [
      ['Nama Penyewa', b.nama_penyewa],
      ['No. HP', b.no_hp_penyewa],
      ['Lapangan', `${b.nama_lapangan} (${b.nama_jenis})`],
      ['Tanggal Main', b.tanggal],
      ['Jam Main', `${b.jam_mulai.slice(0, 5)} - ${b.jam_selesai.slice(0, 5)} WIB`],
      ['Durasi', `${b.durasi_jam} Jam`],
      ['Status', statusLabel],
    ];

    let y = 158;
    for (const [label, val] of details) {
      doc.fontSize(10).font('Helvetica').fillColor('#64748B').text(label, 36, y);
      doc.fontSize(10).font('Helvetica-Bold').fillColor('#0F172A').text(String(val), 160, y);
      y += 24;
    }

    doc.moveTo(36, y + 6).lineTo(doc.page.width - 36, y + 6).strokeColor('#E2E8F0').stroke();
    doc.rect(36, y + 18, doc.page.width - 72, 46).fill('#ECFDF5');
    doc.fillColor('#065F46').fontSize(10).font('Helvetica').text('TOTAL BIAYA SEWA', 50, y + 28);
    doc.fillColor('#006B44').fontSize(16).font('Helvetica-Bold').text(formatRupiah(b.total_biaya), 50, y + 42);

    doc.fillColor('#64748B').fontSize(8.5).font('Helvetica').text(
      'Tunjukkan bukti booking ini kepada petugas lapangan saat melakukan pembayaran atau check-in.',
      36,
      y + 84,
      { width: doc.page.width - 72, align: 'center' }
    );

    doc.end();
  } catch (err) {
    console.error('downloadBuktiPdf error:', err);
    return res.status(500).json({ message: 'Gagal mengunduh PDF bukti booking.' });
  }
}

async function konfirmasiBayar(req, res) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM booking WHERE id = ? LIMIT 1 FOR UPDATE', [req.params.id]);
    if (!rows.length) {
      await conn.rollback();
      return res.status(404).json({ message: 'Booking tidak ditemukan.' });
    }

    const booking = rows[0];
    if (booking.status !== 'menunggu_pembayaran') {
      await conn.rollback();
      return res.status(400).json({
        message: `Pembayaran hanya dapat dikonfirmasi jika status menunggu_pembayaran (status saat ini: ${booking.status}).`,
      });
    }

    await conn.query("UPDATE booking SET status = 'dibayar' WHERE id = ?", [booking.id]);
    await catatAuditLog(conn, {
      userId: req.user.id,
      aksi: 'bayar',
      bookingId: booking.id,
      keterangan: `Konfirmasi pembayaran ${booking.kode_booking} sebesar ${formatRupiah(booking.total_biaya)}`,
    });

    await conn.commit();
    return res.json({ message: `Pembayaran ${booking.kode_booking} berhasil dikonfirmasi.` });
  } catch (err) {
    await conn.rollback();
    console.error('konfirmasiBayar error:', err);
    return res.status(500).json({ message: 'Gagal mengonfirmasi pembayaran.' });
  } finally {
    conn.release();
  }
}

async function tandaiSelesai(req, res) {
  try {
    const [rows] = await pool.query('SELECT * FROM booking WHERE id = ? LIMIT 1', [req.params.id]);
    if (!rows.length) {
      return res.status(404).json({ message: 'Booking tidak ditemukan.' });
    }

    const booking = rows[0];
    if (booking.status !== 'dibayar') {
      return res.status(400).json({
        message: 'Hanya booking berstatus dibayar yang dapat ditandai selesai.',
      });
    }

    await pool.query("UPDATE booking SET status = 'selesai' WHERE id = ?", [booking.id]);
    return res.json({ message: `Booking ${booking.kode_booking} telah ditandai selesai.` });
  } catch (err) {
    console.error('tandaiSelesai error:', err);
    return res.status(500).json({ message: 'Gagal menandai booking selesai.' });
  }
}

async function batalkanBooking(req, res) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM booking WHERE id = ? LIMIT 1 FOR UPDATE', [req.params.id]);
    if (!rows.length) {
      await conn.rollback();
      return res.status(404).json({ message: 'Booking tidak ditemukan.' });
    }

    const booking = rows[0];

    if (req.user.role === 'penyewa') {
      if (booking.user_id !== req.user.id) {
        await conn.rollback();
        return res.status(403).json({ message: 'Anda hanya dapat membatalkan booking milik sendiri.' });
      }
      if (booking.status !== 'menunggu_pembayaran') {
        await conn.rollback();
        return res.status(400).json({
          message: 'Booking hanya dapat dibatalkan selama statusnya masih menunggu_pembayaran.',
        });
      }
    } else if (req.user.role === 'petugas') {
      if (!['menunggu_pembayaran', 'dibayar'].includes(booking.status)) {
        await conn.rollback();
        return res.status(400).json({
          message: `Booking berstatus "${booking.status}" tidak dapat dibatalkan.`,
        });
      }
    }

    await conn.query("UPDATE booking SET status = 'dibatalkan' WHERE id = ?", [booking.id]);
    await catatAuditLog(conn, {
      userId: req.user.id,
      aksi: 'batal',
      bookingId: booking.id,
      keterangan: `Pembatalan booking ${booking.kode_booking} oleh ${req.user.role}`,
    });

    await conn.commit();
    return res.json({ message: `Booking ${booking.kode_booking} berhasil dibatalkan.` });
  } catch (err) {
    await conn.rollback();
    console.error('batalkanBooking error:', err);
    return res.status(500).json({ message: 'Gagal membatalkan booking.' });
  } finally {
    conn.release();
  }
}

module.exports = {
  previewBiaya,
  createBooking,
  listBookings,
  getBookingById,
  downloadBuktiPdf,
  konfirmasiBayar,
  tandaiSelesai,
  batalkanBooking,
};
