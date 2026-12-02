const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
require('dotenv').config();

function createFieldSvg(filename, title, subtitle, bg1, bg2, accent) {
  const dir = path.join(__dirname, '../uploads/fields');
  fs.mkdirSync(dir, { recursive: true });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${bg1}"/>
      <stop offset="100%" stop-color="${bg2}"/>
    </linearGradient>
  </defs>
  <rect width="800" height="450" fill="url(#g)"/>
  <rect x="48" y="42" width="704" height="366" rx="18" fill="none" stroke="${accent}" stroke-width="4" stroke-opacity="0.65"/>
  <line x1="400" y1="42" x2="400" y2="408" stroke="${accent}" stroke-width="3" stroke-opacity="0.5"/>
  <circle cx="400" cy="225" r="68" fill="none" stroke="${accent}" stroke-width="3" stroke-opacity="0.5"/>
  <circle cx="400" cy="225" r="6" fill="${accent}" fill-opacity="0.8"/>
  <rect x="48" y="135" width="90" height="180" fill="none" stroke="${accent}" stroke-width="3" stroke-opacity="0.5"/>
  <rect x="662" y="135" width="90" height="180" fill="none" stroke="${accent}" stroke-width="3" stroke-opacity="0.5"/>
  <rect x="68" y="328" width="420" height="58" rx="12" fill="#0F172A" fill-opacity="0.68"/>
  <text x="86" y="355" fill="#FFFFFF" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="700">${title}</text>
  <text x="86" y="376" fill="#CBD5E1" font-family="Segoe UI, Arial, sans-serif" font-size="13">${subtitle}</text>
</svg>`;
  fs.writeFileSync(path.join(dir, filename), svg, 'utf8');
  return `/uploads/fields/${filename}`;
}

function getDateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function runSeed() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    multipleStatements: true,
  });

  try {
    const schemaPath = path.join(__dirname, '../database/skema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await conn.query(schemaSql);
    await conn.query(`USE \`${process.env.DB_NAME || 'sportrent_db'}\``);

    // 1. Seed Users (minimal 2 penyewa, 1 petugas, 1 admin — semua data dummy)
    const passwordHash = await bcrypt.hash('password123', 10);
    const users = [
      ['Budi Santoso', 'admin', passwordHash, 'admin', '081234567890', 'aktif'],
      ['Siti Aminah', 'petugas', passwordHash, 'petugas', '082198765432', 'aktif'],
      ['Ahmad Fadli', 'penyewa1', passwordHash, 'penyewa', '081399887766', 'aktif'],
      ['Rian Hidayat', 'penyewa2', passwordHash, 'penyewa', '085711223344', 'aktif'],
      ['Dimas Satria', 'penyewa3', passwordHash, 'penyewa', '087812003399', 'aktif'],
    ];

    await conn.query(
      'INSERT INTO users (nama, username, password, role, no_hp, status) VALUES ?',
      [users]
    );

    // 2. Seed Jenis Lapangan (wajib 7 jenis sesuai soal PDF 6a)
    const jenisList = [
      ['Sepak Bola', 'Lapangan rumput standar outdoor'],
      ['Mini Soccer', 'Rumput sintetis 7 vs 7'],
      ['Futsal', 'Lapangan vinyl interlock indoor'],
      ['Voli', 'Lapangan indoor semen & karpet'],
      ['Tennis', 'Hardcourt outdoor'],
      ['Padel', 'Lapangan kaca dengan rumput sintetis'],
      ['Badminton', 'Karpet vinyl standar PBSI'],
    ];

    await conn.query('INSERT INTO jenis_lapangan (nama, keterangan) VALUES ?', [jenisList]);

    // 3. Generate gambar dummy & Seed Lapangan (minimal 3 lapangan)
    const imgFutsal = createFieldSvg(
      'default-futsal.svg',
      'Lapangan Futsal Vinyl A',
      'Indoor Interlock • Lampu LED 17:00',
      '#065F46',
      '#047857',
      '#A7F3D0'
    );
    const imgMiniSoccer = createFieldSvg(
      'default-minisoccer.svg',
      'Mini Soccer Arena',
      'Rumput Sintetis Outdoor • Lampu Sorot 17:00',
      '#064E3B',
      '#0F766E',
      '#6EE7B7'
    );
    const imgBadminton = createFieldSvg(
      'default-badminton.svg',
      'Badminton Court 1',
      'Karpet Vinyl PBSI • Indoor AC',
      '#0F766E',
      '#0369A1',
      '#BAE6FD'
    );
    const imgPadel = createFieldSvg(
      'default-padel.svg',
      'Padel Glass Court 1',
      'Panoramic Glass • Synthetic Turf',
      '#1E3A8A',
      '#047857',
      '#93C5FD'
    );
    const imgTennis = createFieldSvg(
      'default-tennis.svg',
      'Tennis Hardcourt',
      'Outdoor Pro Surface • Perawatan',
      '#1E293B',
      '#334155',
      '#CBD5E1'
    );

    const lapanganList = [
      ['Lapangan Futsal Vinyl A', 3, imgFutsal, '07:00:00', '23:00:00', '17:00:00', 'tersedia'],
      ['Mini Soccer Arena', 2, imgMiniSoccer, '06:00:00', '23:00:00', '17:00:00', 'tersedia'],
      ['Badminton Court 1', 7, imgBadminton, '07:00:00', '23:00:00', '17:00:00', 'tersedia'],
      ['Padel Glass Court 1', 6, imgPadel, '07:00:00', '22:00:00', '17:00:00', 'tersedia'],
      ['Tennis Hardcourt', 5, imgTennis, '06:00:00', '22:00:00', '17:00:00', 'perawatan'],
    ];

    await conn.query(
      'INSERT INTO lapangan (nama, jenis_id, gambar, jam_buka, jam_tutup, jam_mulai_lampu, status) VALUES ?',
      [lapanganList]
    );

    // 4. Seed Tarif lengkap (weekday/weekend x tanpa lampu/dengan lampu)
    const tarifMatrix = [
      // Futsal Vinyl A (id=1)
      [1, 'weekday', 0, 120000],
      [1, 'weekday', 1, 150000],
      [1, 'weekend', 0, 150000],
      [1, 'weekend', 1, 180000],
      // Mini Soccer Arena (id=2)
      [2, 'weekday', 0, 250000],
      [2, 'weekday', 1, 320000],
      [2, 'weekend', 0, 300000],
      [2, 'weekend', 1, 375000],
      // Badminton Court 1 (id=3)
      [3, 'weekday', 0, 75000],
      [3, 'weekday', 1, 95000],
      [3, 'weekend', 0, 95000],
      [3, 'weekend', 1, 115000],
      // Padel Glass Court 1 (id=4)
      [4, 'weekday', 0, 180000],
      [4, 'weekday', 1, 220000],
      [4, 'weekend', 0, 220000],
      [4, 'weekend', 1, 260000],
      // Tennis Hardcourt (id=5)
      [5, 'weekday', 0, 140000],
      [5, 'weekday', 1, 175000],
      [5, 'weekend', 0, 175000],
      [5, 'weekend', 1, 210000],
    ];

    await conn.query(
      'INSERT INTO tarif (lapangan_id, tipe_hari, pakai_lampu, harga_per_jam) VALUES ?',
      [tarifMatrix]
    );

    // 5. Seed Sample Bookings
    const today = getDateOffset(0);
    const tomorrow = getDateOffset(1);
    const yesterday = getDateOffset(-1);

    const bookings = [
      ['#BK-001', 3, 1, yesterday, '18:00:00', '20:00:00', 2, 300000, 'selesai', 3],
      ['#BK-002', 4, 3, today, '15:00:00', '17:00:00', 2, 150000, 'dibayar', 4],
      ['#BK-003', 3, 1, today, '19:00:00', '21:00:00', 2, 300000, 'menunggu_pembayaran', 3],
      ['#BK-004', 5, 2, tomorrow, '16:00:00', '18:00:00', 2, 570000, 'dibayar', 2],
      ['#BK-005', 4, 4, tomorrow, '10:00:00', '12:00:00', 2, 360000, 'dibatalkan', 4],
    ];

    await conn.query(
      `INSERT INTO booking
       (kode_booking, user_id, lapangan_id, tanggal, jam_mulai, jam_selesai, durasi_jam, total_biaya, status, dibuat_oleh)
       VALUES ?`,
      [bookings]
    );

    // 6. Seed Audit Logs
    const logs = [
      [1, 'login', null, 'Login berhasil ke panel admin (IP: 127.0.0.1)'],
      [3, 'booking', 1, 'Reservasi #BK-001 - Lapangan Futsal Vinyl A slot 18:00 - 20:00'],
      [2, 'bayar', 1, 'Konfirmasi pembayaran #BK-001 sebesar Rp 300.000'],
      [4, 'booking', 2, 'Reservasi #BK-002 - Badminton Court 1 slot 15:00 - 17:00'],
      [2, 'bayar', 2, 'Konfirmasi pembayaran #BK-002 sebesar Rp 150.000'],
      [3, 'booking', 3, 'Reservasi #BK-003 - Lapangan Futsal Vinyl A slot 19:00 - 21:00'],
      [2, 'booking', 4, 'Reservasi #BK-004 - Mini Soccer Arena (oleh Petugas)'],
      [4, 'batal', 5, 'Pembatalan booking #BK-005 oleh penyewa'],
    ];

    await conn.query(
      'INSERT INTO audit_log (user_id, aksi, booking_id, keterangan) VALUES ?',
      [logs]
    );

    console.log('Seed SPORTRENT database selesai!');
    console.log('Akun dummy (semua password: password123):');
    console.log(' - Admin   : username "admin"');
    console.log(' - Petugas : username "petugas"');
    console.log(' - Penyewa : username "penyewa1", "penyewa2", "penyewa3"');
  } finally {
    await conn.end();
  }
}

runSeed().catch((err) => {
  console.error('Seed gagal:', err);
  process.exit(1);
});
