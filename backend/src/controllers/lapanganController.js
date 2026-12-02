const fs = require('fs');
const path = require('path');
const pool = require('../config/database');
const { parseTimeToHour, getTipeHari } = require('../utils/bookingHelper');

function normalizeTime(t, fallback) {
  if (!t) return fallback;
  const trimmed = String(t).trim();
  return trimmed.length === 5 ? `${trimmed}:00` : trimmed;
}

async function getAllLapangan(req, res) {
  try {
    const search = (req.query.search || '').trim();
    const jenisId = req.query.jenis_id || '';
    const status = req.query.status || '';

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(l.nama LIKE ? OR jl.nama LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (jenisId) {
      conditions.push('l.jenis_id = ?');
      params.push(jenisId);
    }
    if (status) {
      conditions.push('l.status = ?');
      params.push(status);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await pool.query(
      `SELECT l.*, jl.nama AS nama_jenis
       FROM lapangan l
       JOIN jenis_lapangan jl ON jl.id = l.jenis_id
       ${whereClause}
       ORDER BY l.id ASC`,
      params
    );

    const [tarifs] = await pool.query('SELECT * FROM tarif ORDER BY lapangan_id, tipe_hari, pakai_lampu');
    const tarifByField = {};
    for (const t of tarifs) {
      if (!tarifByField[t.lapangan_id]) tarifByField[t.lapangan_id] = [];
      tarifByField[t.lapangan_id].push(t);
    }

    const data = rows.map((row) => ({
      ...row,
      tarif: tarifByField[row.id] || [],
    }));

    return res.json({ data });
  } catch (err) {
    console.error('getAllLapangan error:', err);
    return res.status(500).json({ message: 'Gagal memuat data lapangan.' });
  }
}

async function getLapanganById(req, res) {
  try {
    const [rows] = await pool.query(
      `SELECT l.*, jl.nama AS nama_jenis
       FROM lapangan l
       JOIN jenis_lapangan jl ON jl.id = l.jenis_id
       WHERE l.id = ? LIMIT 1`,
      [req.params.id]
    );

    if (!rows.length) {
      return res.status(404).json({ message: 'Lapangan tidak ditemukan.' });
    }

    const [tarifs] = await pool.query('SELECT * FROM tarif WHERE lapangan_id = ?', [req.params.id]);
    return res.json({ data: { ...rows[0], tarif: tarifs } });
  } catch (err) {
    console.error('getLapanganById error:', err);
    return res.status(500).json({ message: 'Gagal memuat detail lapangan.' });
  }
}

function buildDaySlots(lapangan, tanggal, bookingsOnDate, tarifMap) {
  const openHour = parseTimeToHour(lapangan.jam_buka);
  const closeHour = parseTimeToHour(lapangan.jam_tutup);
  const lampHour = parseTimeToHour(lapangan.jam_mulai_lampu);
  const tipeHari = getTipeHari(tanggal);

  const slots = [];
  for (let h = openHour; h < closeHour; h += 1) {
    const slotStart = `${String(h).padStart(2, '0')}:00:00`;
    const slotEnd = `${String(h + 1).padStart(2, '0')}:00:00`;
    const pakaiLampu = h >= lampHour ? 1 : 0;
    const harga = tarifMap.get(`${tipeHari}-${pakaiLampu}`) ?? null;

    const matchBooking = bookingsOnDate.find(
      (b) => b.jam_mulai <= slotStart && b.jam_selesai >= slotEnd
    );

    slots.push({
      hour: h,
      jam_mulai: `${String(h).padStart(2, '0')}:00`,
      jam_selesai: `${String(h + 1).padStart(2, '0')}:00`,
      pakai_lampu: pakaiLampu,
      harga_per_jam: harga,
      terisi: Boolean(matchBooking),
      booking: matchBooking
        ? {
            id: matchBooking.id,
            kode_booking: matchBooking.kode_booking,
            status: matchBooking.status,
            nama_penyewa: matchBooking.nama_penyewa,
          }
        : null,
    });
  }

  return slots;
}

async function getJadwalHarian(req, res) {
  try {
    const { id } = req.params;
    const tanggal = req.query.tanggal;

    if (!tanggal) {
      return res.status(400).json({ message: 'Parameter tanggal wajib diisi (YYYY-MM-DD).' });
    }

    const [fields] = await pool.query(
      `SELECT l.*, jl.nama AS nama_jenis
       FROM lapangan l
       JOIN jenis_lapangan jl ON jl.id = l.jenis_id
       WHERE l.id = ? LIMIT 1`,
      [id]
    );

    if (!fields.length) {
      return res.status(404).json({ message: 'Lapangan tidak ditemukan.' });
    }

    const lapangan = fields[0];
    const tipeHari = getTipeHari(tanggal);
    if (!tipeHari) {
      return res.status(400).json({ message: 'Format tanggal tidak valid.' });
    }

    const [bookings] = await pool.query(
      `SELECT b.id, b.kode_booking, b.jam_mulai, b.jam_selesai, b.status, u.nama AS nama_penyewa
       FROM booking b
       JOIN users u ON u.id = b.user_id
       WHERE b.lapangan_id = ? AND b.tanggal = ? AND b.status <> 'dibatalkan'
       ORDER BY b.jam_mulai ASC`,
      [id, tanggal]
    );

    const [tarifs] = await pool.query('SELECT * FROM tarif WHERE lapangan_id = ?', [id]);
    const tarifMap = new Map();
    for (const t of tarifs) {
      tarifMap.set(`${t.tipe_hari}-${Number(t.pakai_lampu)}`, Number(t.harga_per_jam));
    }

    const slots = buildDaySlots(lapangan, tanggal, bookings, tarifMap);

    return res.json({
      lapangan,
      tanggal,
      tipe_hari: tipeHari,
      slots,
    });
  } catch (err) {
    console.error('getJadwalHarian error:', err);
    return res.status(500).json({ message: 'Gagal memuat jadwal harian lapangan.' });
  }
}

async function getJadwalMingguan(req, res) {
  try {
    const { id } = req.params;
    const startDateStr = req.query.start_date;

    if (!startDateStr) {
      return res.status(400).json({ message: 'Parameter start_date wajib diisi (YYYY-MM-DD).' });
    }

    const [fields] = await pool.query(
      `SELECT l.*, jl.nama AS nama_jenis
       FROM lapangan l
       JOIN jenis_lapangan jl ON jl.id = l.jenis_id
       WHERE l.id = ? LIMIT 1`,
      [id]
    );

    if (!fields.length) {
      return res.status(404).json({ message: 'Lapangan tidak ditemukan.' });
    }

    const lapangan = fields[0];
    const dates = [];
    const baseDate = new Date(`${startDateStr}T00:00:00`);
    if (Number.isNaN(baseDate.getTime())) {
      return res.status(400).json({ message: 'Format start_date tidak valid.' });
    }

    for (let i = 0; i < 7; i += 1) {
      const d = new Date(baseDate);
      d.setDate(baseDate.getDate() + i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      dates.push(`${y}-${m}-${day}`);
    }

    const [bookings] = await pool.query(
      `SELECT b.id, b.kode_booking, b.tanggal, b.jam_mulai, b.jam_selesai, b.status, u.nama AS nama_penyewa
       FROM booking b
       JOIN users u ON u.id = b.user_id
       WHERE b.lapangan_id = ? AND b.tanggal BETWEEN ? AND ? AND b.status <> 'dibatalkan'`,
      [id, dates[0], dates[6]]
    );

    const [tarifs] = await pool.query('SELECT * FROM tarif WHERE lapangan_id = ?', [id]);
    const tarifMap = new Map();
    for (const t of tarifs) {
      tarifMap.set(`${t.tipe_hari}-${Number(t.pakai_lampu)}`, Number(t.harga_per_jam));
    }

    const days = dates.map((tgl) => {
      const dayBookings = bookings.filter((b) => b.tanggal === tgl);
      return {
        tanggal: tgl,
        tipe_hari: getTipeHari(tgl),
        slots: buildDaySlots(lapangan, tgl, dayBookings, tarifMap),
      };
    });

    return res.json({ lapangan, start_date: dates[0], end_date: dates[6], days });
  } catch (err) {
    console.error('getJadwalMingguan error:', err);
    return res.status(500).json({ message: 'Gagal memuat jadwal mingguan.' });
  }
}

async function createLapangan(req, res) {
  try {
    const { nama, jenis_id, jam_buka, jam_tutup, jam_mulai_lampu, status } = req.body;

    if (!nama || !jenis_id) {
      return res.status(400).json({ message: 'Nama lapangan dan jenis lapangan wajib diisi.' });
    }

    const buka = normalizeTime(jam_buka, '07:00:00');
    const tutup = normalizeTime(jam_tutup, '23:00:00');
    const lampu = normalizeTime(jam_mulai_lampu, '17:00:00');

    const openHour = parseTimeToHour(buka);
    const closeHour = parseTimeToHour(tutup);
    const lampHour = parseTimeToHour(lampu);

    if (openHour === null || closeHour === null || lampHour === null) {
      return res.status(400).json({ message: 'Jam buka, jam tutup, dan jam mulai lampu harus jam bulat (misal 07:00).' });
    }
    if (openHour >= closeHour) {
      return res.status(400).json({ message: 'Jam tutup harus lebih besar dari jam buka.' });
    }

    const gambarPath = req.file ? `/uploads/fields/${req.file.filename}` : null;

    const [result] = await pool.query(
      `INSERT INTO lapangan (nama, jenis_id, gambar, jam_buka, jam_tutup, jam_mulai_lampu, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [String(nama).trim(), jenis_id, gambarPath, buka, tutup, lampu, status || 'tersedia']
    );

    return res.status(201).json({
      message: 'Data lapangan berhasil ditambahkan.',
      id: result.insertId,
    });
  } catch (err) {
    console.error('createLapangan error:', err);
    return res.status(500).json({ message: 'Gagal menambahkan data lapangan.' });
  }
}

async function updateLapangan(req, res) {
  try {
    const { id } = req.params;
    const { nama, jenis_id, jam_buka, jam_tutup, jam_mulai_lampu, status } = req.body;

    const [existing] = await pool.query('SELECT * FROM lapangan WHERE id = ? LIMIT 1', [id]);
    if (!existing.length) {
      return res.status(404).json({ message: 'Lapangan tidak ditemukan.' });
    }

    const current = existing[0];
    const buka = normalizeTime(jam_buka, current.jam_buka);
    const tutup = normalizeTime(jam_tutup, current.jam_tutup);
    const lampu = normalizeTime(jam_mulai_lampu, current.jam_mulai_lampu);

    const openHour = parseTimeToHour(buka);
    const closeHour = parseTimeToHour(tutup);
    const lampHour = parseTimeToHour(lampu);

    if (openHour === null || closeHour === null || lampHour === null) {
      return res.status(400).json({ message: 'Jam buka, jam tutup, dan jam mulai lampu harus jam bulat.' });
    }
    if (openHour >= closeHour) {
      return res.status(400).json({ message: 'Jam tutup harus lebih besar dari jam buka.' });
    }

    let gambarPath = current.gambar;
    if (req.file) {
      gambarPath = `/uploads/fields/${req.file.filename}`;
      if (current.gambar && current.gambar.startsWith('/uploads/fields/') && !current.gambar.includes('default-')) {
        const oldPath = path.join(__dirname, '../..', current.gambar);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
    }

    await pool.query(
      `UPDATE lapangan
       SET nama = ?, jenis_id = ?, gambar = ?, jam_buka = ?, jam_tutup = ?, jam_mulai_lampu = ?, status = ?
       WHERE id = ?`,
      [
        nama ? String(nama).trim() : current.nama,
        jenis_id || current.jenis_id,
        gambarPath,
        buka,
        tutup,
        lampu,
        status || current.status,
        id,
      ]
    );

    return res.json({ message: 'Data lapangan berhasil diperbarui.' });
  } catch (err) {
    console.error('updateLapangan error:', err);
    return res.status(500).json({ message: 'Gagal memperbarui data lapangan.' });
  }
}

async function deleteLapangan(req, res) {
  try {
    const { id } = req.params;
    const [bookings] = await pool.query('SELECT COUNT(*) AS cnt FROM booking WHERE lapangan_id = ?', [id]);
    if (bookings[0].cnt > 0) {
      return res.status(400).json({
        message: 'Lapangan memiliki riwayat booking. Ubah status menjadi Nonaktif jika tidak digunakan lagi.',
      });
    }

    const [result] = await pool.query('DELETE FROM lapangan WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Lapangan tidak ditemukan.' });
    }

    return res.json({ message: 'Data lapangan berhasil dihapus.' });
  } catch (err) {
    console.error('deleteLapangan error:', err);
    return res.status(500).json({ message: 'Gagal menghapus data lapangan.' });
  }
}

module.exports = {
  getAllLapangan,
  getLapanganById,
  getJadwalHarian,
  getJadwalMingguan,
  createLapangan,
  updateLapangan,
  deleteLapangan,
};
