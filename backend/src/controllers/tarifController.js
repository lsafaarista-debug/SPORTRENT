const pool = require('../config/database');

async function getAllTarif(req, res) {
  try {
    const lapanganId = req.query.lapangan_id || '';
    const tipeHari = req.query.tipe_hari || '';

    const conditions = [];
    const params = [];

    if (lapanganId) {
      conditions.push('t.lapangan_id = ?');
      params.push(lapanganId);
    }
    if (tipeHari) {
      conditions.push('t.tipe_hari = ?');
      params.push(tipeHari);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await pool.query(
      `SELECT t.*, l.nama AS nama_lapangan, l.jam_buka, l.jam_tutup, l.jam_mulai_lampu, jl.nama AS nama_jenis
       FROM tarif t
       JOIN lapangan l ON l.id = t.lapangan_id
       JOIN jenis_lapangan jl ON jl.id = l.jenis_id
       ${where}
       ORDER BY l.nama ASC, t.tipe_hari ASC, t.pakai_lampu ASC`,
      params
    );

    return res.json({ data: rows });
  } catch (err) {
    console.error('getAllTarif error:', err);
    return res.status(500).json({ message: 'Gagal memuat data tarif.' });
  }
}

async function createTarif(req, res) {
  try {
    const { lapangan_id, tipe_hari, pakai_lampu, harga_per_jam } = req.body;

    if (!lapangan_id || !tipe_hari || harga_per_jam === undefined || harga_per_jam === '') {
      return res.status(400).json({ message: 'Lapangan, tipe hari, penggunaan lampu, dan harga wajib diisi.' });
    }

    const harga = Number(harga_per_jam);
    if (!Number.isFinite(harga) || harga < 0) {
      return res.status(400).json({ message: 'Harga per jam harus berupa angka valid.' });
    }

    const lampuVal = Number(pakai_lampu) ? 1 : 0;

    const [existing] = await pool.query(
      'SELECT id FROM tarif WHERE lapangan_id = ? AND tipe_hari = ? AND pakai_lampu = ? LIMIT 1',
      [lapangan_id, tipe_hari, lampuVal]
    );

    if (existing.length) {
      await pool.query('UPDATE tarif SET harga_per_jam = ? WHERE id = ?', [harga, existing[0].id]);
      return res.json({ message: 'Tarif yang sudah ada berhasil diperbarui.', id: existing[0].id });
    }

    const [result] = await pool.query(
      'INSERT INTO tarif (lapangan_id, tipe_hari, pakai_lampu, harga_per_jam) VALUES (?, ?, ?, ?)',
      [lapangan_id, tipe_hari, lampuVal, harga]
    );

    return res.status(201).json({ message: 'Tarif lapangan berhasil disimpan.', id: result.insertId });
  } catch (err) {
    console.error('createTarif error:', err);
    return res.status(500).json({ message: 'Gagal menyimpan data tarif.' });
  }
}

async function updateTarif(req, res) {
  try {
    const { id } = req.params;
    const { lapangan_id, tipe_hari, pakai_lampu, harga_per_jam } = req.body;

    const harga = Number(harga_per_jam);
    if (!Number.isFinite(harga) || harga < 0) {
      return res.status(400).json({ message: 'Harga per jam harus berupa angka valid.' });
    }

    const lampuVal = Number(pakai_lampu) ? 1 : 0;

    const [dup] = await pool.query(
      'SELECT id FROM tarif WHERE lapangan_id = ? AND tipe_hari = ? AND pakai_lampu = ? AND id <> ? LIMIT 1',
      [lapangan_id, tipe_hari, lampuVal, id]
    );
    if (dup.length) {
      return res.status(409).json({ message: 'Kombinasi lapangan, tipe hari, dan lampu sudah ada.' });
    }

    const [result] = await pool.query(
      'UPDATE tarif SET lapangan_id = ?, tipe_hari = ?, pakai_lampu = ?, harga_per_jam = ? WHERE id = ?',
      [lapangan_id, tipe_hari, lampuVal, harga, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Data tarif tidak ditemukan.' });
    }

    return res.json({ message: 'Data tarif berhasil diperbarui.' });
  } catch (err) {
    console.error('updateTarif error:', err);
    return res.status(500).json({ message: 'Gagal memperbarui data tarif.' });
  }
}

async function deleteTarif(req, res) {
  try {
    const [result] = await pool.query('DELETE FROM tarif WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Data tarif tidak ditemukan.' });
    }
    return res.json({ message: 'Data tarif berhasil dihapus.' });
  } catch (err) {
    console.error('deleteTarif error:', err);
    return res.status(500).json({ message: 'Gagal menghapus data tarif.' });
  }
}

module.exports = { getAllTarif, createTarif, updateTarif, deleteTarif };
