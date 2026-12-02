const bcrypt = require('bcryptjs');
const pool = require('../config/database');

async function getAllUsers(req, res) {
  try {
    const search = (req.query.search || '').trim();
    const role = req.query.role || '';
    const status = req.query.status || '';
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 10)));
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(nama LIKE ? OR username LIKE ? OR no_hp LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (role) {
      conditions.push('role = ?');
      params.push(role);
    }
    if (status) {
      conditions.push('status = ?');
      params.push(status);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM users ${where}`, params);
    const total = Number(countRows[0].total);

    const [rows] = await pool.query(
      `SELECT id, nama, username, role, no_hp, status, created_at
       FROM users
       ${where}
       ORDER BY id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const [summaryRows] = await pool.query(
      `SELECT
         COUNT(*) AS total_terdaftar,
         SUM(CASE WHEN role = 'penyewa' AND status = 'aktif' THEN 1 ELSE 0 END) AS penyewa_aktif,
         SUM(CASE WHEN role = 'petugas' THEN 1 ELSE 0 END) AS total_petugas,
         SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS total_admin
       FROM users`
    );

    return res.json({
      data: rows,
      summary: summaryRows[0],
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('getAllUsers error:', err);
    return res.status(500).json({ message: 'Gagal memuat data user.' });
  }
}

async function getDaftarPenyewa(req, res) {
  try {
    const search = (req.query.search || '').trim();
    const conditions = ["role = 'penyewa'", "status = 'aktif'"];
    const params = [];
    if (search) {
      conditions.push('(nama LIKE ? OR username LIKE ? OR no_hp LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const [rows] = await pool.query(
      `SELECT id, nama, username, no_hp
       FROM users
       WHERE ${conditions.join(' AND ')}
       ORDER BY nama ASC
       LIMIT 50`,
      params
    );

    return res.json({ data: rows });
  } catch (err) {
    console.error('getDaftarPenyewa error:', err);
    return res.status(500).json({ message: 'Gagal memuat daftar penyewa.' });
  }
}

async function createUser(req, res) {
  try {
    const { nama, username, password, role, no_hp, status } = req.body;
    if (!nama || !username || !password || !role || !no_hp) {
      return res.status(400).json({ message: 'Semua field wajib diisi.' });
    }

    const cleanUsername = String(username).trim().toLowerCase();
    if (cleanUsername.length < 4 || /\s/.test(cleanUsername)) {
      return res.status(400).json({ message: 'Username minimal 4 karakter tanpa spasi.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password minimal 6 karakter.' });
    }

    const [dup] = await pool.query('SELECT id FROM users WHERE username = ? LIMIT 1', [cleanUsername]);
    if (dup.length) {
      return res.status(409).json({ message: 'Username sudah terdaftar.' });
    }

    const hash = await bcrypt.hash(String(password), 10);
    const [result] = await pool.query(
      'INSERT INTO users (nama, username, password, role, no_hp, status) VALUES (?, ?, ?, ?, ?, ?)',
      [String(nama).trim(), cleanUsername, hash, role, String(no_hp).trim(), status || 'aktif']
    );

    return res.status(201).json({ message: 'User berhasil ditambahkan.', id: result.insertId });
  } catch (err) {
    console.error('createUser error:', err);
    return res.status(500).json({ message: 'Gagal menambahkan user.' });
  }
}

async function updateUser(req, res) {
  try {
    const { id } = req.params;
    const { nama, username, password, role, no_hp, status } = req.body;

    const [existing] = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
    if (!existing.length) {
      return res.status(404).json({ message: 'User tidak ditemukan.' });
    }

    const current = existing[0];
    const cleanUsername = username ? String(username).trim().toLowerCase() : current.username;

    const [dup] = await pool.query('SELECT id FROM users WHERE username = ? AND id <> ? LIMIT 1', [
      cleanUsername,
      id,
    ]);
    if (dup.length) {
      return res.status(409).json({ message: 'Username sudah digunakan akun lain.' });
    }

    let passwordHash = current.password;
    if (password && String(password).trim() !== '') {
      if (String(password).length < 6) {
        return res.status(400).json({ message: 'Password baru minimal 6 karakter.' });
      }
      passwordHash = await bcrypt.hash(String(password), 10);
    }

    await pool.query(
      `UPDATE users
       SET nama = ?, username = ?, password = ?, role = ?, no_hp = ?, status = ?
       WHERE id = ?`,
      [
        nama ? String(nama).trim() : current.nama,
        cleanUsername,
        passwordHash,
        role || current.role,
        no_hp ? String(no_hp).trim() : current.no_hp,
        status || current.status,
        id,
      ]
    );

    return res.json({ message: 'Data user berhasil diperbarui.' });
  } catch (err) {
    console.error('updateUser error:', err);
    return res.status(500).json({ message: 'Gagal memperbarui data user.' });
  }
}

async function deleteUser(req, res) {
  try {
    const { id } = req.params;
    if (Number(id) === req.user.id) {
      return res.status(400).json({ message: 'Tidak dapat menghapus akun yang sedang login.' });
    }

    const [bookings] = await pool.query('SELECT COUNT(*) AS cnt FROM booking WHERE user_id = ?', [id]);
    if (bookings[0].cnt > 0) {
      return res.status(400).json({
        message: 'User memiliki riwayat booking. Ubah status menjadi Nonaktif sebagai gantinya.',
      });
    }

    const [result] = await pool.query('DELETE FROM users WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'User tidak ditemukan.' });
    }

    return res.json({ message: 'User berhasil dihapus.' });
  } catch (err) {
    console.error('deleteUser error:', err);
    return res.status(500).json({ message: 'Gagal menghapus user.' });
  }
}

module.exports = { getAllUsers, getDaftarPenyewa, createUser, updateUser, deleteUser };
