const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/database');
const { catatAuditLog } = require('../utils/auditLogger');

async function register(req, res) {
  try {
    const { nama, username, password, no_hp } = req.body;

    if (!nama || !username || !password || !no_hp) {
      return res.status(400).json({ message: 'Nama lengkap, username, nomor HP, dan password wajib diisi.' });
    }
    if (String(username).trim().length < 4 || /\s/.test(String(username).trim())) {
      return res.status(400).json({ message: 'Username minimal 4 karakter dan tidak boleh mengandung spasi.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password minimal 6 karakter.' });
    }

    const cleanUsername = String(username).trim().toLowerCase();
    const [existing] = await pool.query('SELECT id FROM users WHERE username = ? LIMIT 1', [cleanUsername]);
    if (existing.length) {
      return res.status(409).json({ message: 'Username sudah terdaftar. Silakan gunakan username lain.' });
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);
    const [result] = await pool.query(
      'INSERT INTO users (nama, username, password, role, no_hp, status) VALUES (?, ?, ?, ?, ?, ?)',
      [String(nama).trim(), cleanUsername, hashedPassword, 'penyewa', String(no_hp).trim(), 'aktif']
    );

    return res.status(201).json({
      message: 'Registrasi berhasil! Silakan login dengan akun Anda.',
      user: {
        id: result.insertId,
        nama: String(nama).trim(),
        username: cleanUsername,
        role: 'penyewa',
        no_hp: String(no_hp).trim(),
      },
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ message: 'Terjadi kesalahan saat mendaftarkan akun.' });
  }
}

async function login(req, res) {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: 'Username dan password wajib diisi.' });
    }

    const cleanUsername = String(username).trim().toLowerCase();
    const [rows] = await pool.query(
      'SELECT id, nama, username, password, role, no_hp, status FROM users WHERE username = ? LIMIT 1',
      [cleanUsername]
    );

    if (!rows.length) {
      return res.status(401).json({ message: 'Username atau password salah.' });
    }

    const user = rows[0];
    if (user.status !== 'aktif') {
      return res.status(403).json({ message: 'Akun Anda sedang dinonaktifkan. Hubungi admin.' });
    }

    const isMatch = await bcrypt.compare(String(password), user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Username atau password salah.' });
    }

    const token = jwt.sign(
      { id: user.id, role: user.role, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
    );

    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '-';
    await catatAuditLog(pool, {
      userId: user.id,
      aksi: 'login',
      keterangan: `Login berhasil sebagai ${user.role} (IP: ${String(ip).replace('::ffff:', '')})`,
    });

    return res.json({
      message: 'Login berhasil.',
      token,
      user: {
        id: user.id,
        nama: user.nama,
        username: user.username,
        role: user.role,
        no_hp: user.no_hp,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ message: 'Terjadi kesalahan saat proses login.' });
  }
}

async function me(req, res) {
  return res.json({ user: req.user });
}

async function logout(_req, res) {
  return res.json({ message: 'Logout berhasil.' });
}

module.exports = { register, login, me, logout };
