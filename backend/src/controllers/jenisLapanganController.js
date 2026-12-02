const pool = require('../config/database');

async function getAllJenis(req, res) {
  try {
    const search = (req.query.search || '').trim();
    let where = '';
    const params = [];

    if (search) {
      where = 'WHERE nama LIKE ? OR keterangan LIKE ?';
      params.push(`%${search}%`, `%${search}%`);
    }

    const [rows] = await pool.query(
      `SELECT jl.*,
              (SELECT COUNT(*) FROM lapangan l WHERE l.jenis_id = jl.id) AS total_lapangan
       FROM jenis_lapangan jl
       ${where}
       ORDER BY jl.id ASC`,
      params
    );

    return res.json({ data: rows });
  } catch (err) {
    console.error('getAllJenis error:', err);
    return res.status(500).json({ message: 'Gagal memuat data jenis lapangan.' });
  }
}

async function createJenis(req, res) {
  try {
    const { nama, keterangan } = req.body;
    if (!nama || !String(nama).trim()) {
      return res.status(400).json({ message: 'Nama jenis lapangan wajib diisi.' });
    }

    const cleanNama = String(nama).trim();
    const [dup] = await pool.query('SELECT id FROM jenis_lapangan WHERE LOWER(nama) = LOWER(?) LIMIT 1', [cleanNama]);
    if (dup.length) {
      return res.status(409).json({ message: 'Jenis lapangan tersebut sudah ada.' });
    }

    const [result] = await pool.query(
      'INSERT INTO jenis_lapangan (nama, keterangan) VALUES (?, ?)',
      [cleanNama, keterangan ? String(keterangan).trim() : null]
    );

    return res.status(201).json({
      message: 'Jenis lapangan berhasil ditambahkan.',
      data: { id: result.insertId, nama: cleanNama, keterangan: keterangan || null },
    });
  } catch (err) {
    console.error('createJenis error:', err);
    return res.status(500).json({ message: 'Gagal menambahkan jenis lapangan.' });
  }
}

async function updateJenis(req, res) {
  try {
    const { id } = req.params;
    const { nama, keterangan } = req.body;
    if (!nama || !String(nama).trim()) {
      return res.status(400).json({ message: 'Nama jenis lapangan wajib diisi.' });
    }

    const cleanNama = String(nama).trim();
    const [dup] = await pool.query(
      'SELECT id FROM jenis_lapangan WHERE LOWER(nama) = LOWER(?) AND id <> ? LIMIT 1',
      [cleanNama, id]
    );
    if (dup.length) {
      return res.status(409).json({ message: 'Nama jenis lapangan sudah digunakan.' });
    }

    const [result] = await pool.query(
      'UPDATE jenis_lapangan SET nama = ?, keterangan = ? WHERE id = ?',
      [cleanNama, keterangan ? String(keterangan).trim() : null, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Jenis lapangan tidak ditemukan.' });
    }

    return res.json({ message: 'Jenis lapangan berhasil diperbarui.' });
  } catch (err) {
    console.error('updateJenis error:', err);
    return res.status(500).json({ message: 'Gagal memperbarui jenis lapangan.' });
  }
}

async function deleteJenis(req, res) {
  try {
    const { id } = req.params;
    const [used] = await pool.query('SELECT COUNT(*) AS cnt FROM lapangan WHERE jenis_id = ?', [id]);
    if (used[0].cnt > 0) {
      return res.status(400).json({
        message: 'Jenis lapangan tidak dapat dihapus karena masih digunakan oleh data lapangan.',
      });
    }

    const [result] = await pool.query('DELETE FROM jenis_lapangan WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Jenis lapangan tidak ditemukan.' });
    }

    return res.json({ message: 'Jenis lapangan berhasil dihapus.' });
  } catch (err) {
    console.error('deleteJenis error:', err);
    return res.status(500).json({ message: 'Gagal menghapus jenis lapangan.' });
  }
}

module.exports = { getAllJenis, createJenis, updateJenis, deleteJenis };
