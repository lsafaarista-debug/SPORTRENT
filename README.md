# SPORTRENT — Aplikasi Penyewaan Lapangan Olahraga
**Uji Asesmen Kelas Industri / UKK Rekayasa Perangkat Lunak (SMKN 8 Malang)**

Aplikasi berbasis web full-stack lengkap dengan pembagian privilege 3 role: **Penyewa**, **Petugas**, dan **Admin**, terintegrasi dengan basis data **MySQL**, backend **Node.js (Express MVC)**, dan frontend modern **React.js + Tailwind CSS** yang dirapikan presisi mengikuti acuan desain Figma SPORTRENT.

> 📘 **Dokumentasi Uji Asesmen Lengkap**: Lihat berkas [FLOWCHART_DAN_PANDUAN_ASESMEN.md](FLOWCHART_DAN_PANDUAN_ASESMEN.md) untuk flowchart proses login & booking (Soal No. 3) serta panduan peragaan presentasi di depan penguji (Soal No. 7).

---

## 📁 Struktur Direktori Proyek

```text
sportrent-app/
├── backend/
│   ├── database/
│   │   └── skema.sql             # Skema DDL 6 tabel sesuai Gambar Kerja PDF
│   ├── uploads/                  # Direktori berkas gambar lapangan
│   ├── src/
│   │   ├── config/database.js    # Koneksi pool MySQL
│   │   ├── controllers/          # Logika MVC (Auth, Lapangan, Tarif, User, Booking, Laporan, Audit)
│   │   ├── middleware/           # Autentikasi JWT, Hak Akses Role, Multer Upload
│   │   ├── routes/               # Modular Express Routes
│   │   ├── utils/                # Helper kalkulasi biaya, bentrok jadwal, audit logger
│   │   ├── seed.js               # Skrip data dummy otomatis (users, 7 jenis lapangan, tarif, booking, audit)
│   │   └── server.js             # Entrypoint Express API Server (melayani API & Frontend dist)
│   ├── .env                      # Konfigurasi port & MySQL database
│   └── package.json
│
├── frontend/
│   ├── dist/                     # Bundle produksi React (siap pakai)
│   ├── src/
│   │   ├── components/           # SidebarLayout, Modal, StatusBadge, Pagination
│   │   ├── context/AuthContext   # Global Auth & Session state
│   │   ├── pages/
│   │   │   ├── LandingPage.jsx   # Beranda publik & katalog lapangan olahraga
│   │   │   ├── LoginPage.jsx     # Halaman Login SPORTRENT + Quick Fill Simulasi
│   │   │   ├── RegisterPage.jsx  # Halaman Pendaftaran Akun Penyewa
│   │   │   ├── PenyewaDashboardPage # Portal & Dashboard Khusus Penyewa
│   │   │   ├── JadwalBookingView # Slot per jam (harian & 7 hari mingguan) + Booking Form
│   │   │   ├── BuktiBookingPage  # Cetak browser & Unduh PDF bukti resmi
│   │   │   ├── PenyewaRiwayatPage# Riwayat booking & pembatalan booking sendiri
│   │   │   ├── PetugasBookingPage# Kasir loket, konfirmasi bayar, booking atas nama penyewa, selesai
│   │   │   └── admin/            # Dashboard, Jenis Lapangan, Lapangan, Tarif, User, Laporan, Audit Log
│   │   ├── services/api.js       # Axios client + JWT interceptor
│   │   └── utils/format.js       # Formatter Rupiah, tanggal, waktu, redirect role
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── package.json
│
├── database/
│   └── skema.sql                 # Salinan file skema DDL MySQL
├── FLOWCHART_DAN_PANDUAN_ASESMEN.md # Flowchart Soal No. 3 & Panduan Presentasi Soal No. 7
└── README.md
```

---

## ⚡ Panduan Menjalankan Aplikasi

### 1. Prasyarat
- **Node.js** (v18 atau lebih baru)
- **MySQL / MariaDB** (melalui XAMPP / Laragon / Standalone)

Pastikan service MySQL aktif pada port `3306` (username: `root`, password: kosong/sesuai konfigurasi Anda).

### 2. Setup Database & Backend
1. Masuk ke folder backend:
   ```bash
   cd backend
   ```
2. Jalankan instalasi dependensi (hanya pertama kali):
   ```bash
   npm install
   ```
3. Eksekusi skrip database & dummy seed:
   ```bash
   npm run seed
   ```
   *Skrip ini akan otomatis membuat database `sportrent_db`, mengeksekusi `skema.sql`, dan mengisikan akun dummy serta data awal.*
4. Jalankan server backend:
   ```bash
   npm start
   ```
   *Backend aktif di `http://localhost:5000` (sekaligus otomatis menyajikan aplikasi frontend di alamat tersebut).*

### 3. Setup Frontend Development (Opsional Jika Ingin Mengembangkan Kode)
1. Buka terminal baru dan masuk ke folder frontend:
   ```bash
   cd frontend
   ```
2. Jalankan instalasi dependensi:
   ```bash
   npm install
   ```
3. Jalankan server development:
   ```bash
   npm run dev
   ```
   *Buka browser pada alamat `http://localhost:5173`.*

---

## 👤 Akun Dummy Pengujian (Password Semua: `password123`)

| Role | Username | Password | Deskripsi Hak Akses |
|---|---|---|---|
| **Admin** | `admin` | `password123` | Kelola master data (jenis lapangan, lapangan, tarif, user), rekap pendapatan + ekspor Excel/PDF, audit log |
| **Petugas** | `petugas` | `password123` | Booking atas nama penyewa, konfirmasi pembayaran, tandai sesi selesai, pembatalan, cetak bukti |
| **Penyewa 1** | `penyewa1` | `password123` | Dashboard penyewa, jadwal & slot kosong, buat booking, riwayat booking & batalkan sendiri, cetak bukti |
| **Penyewa 2** | `penyewa2` | `password123` | Akun penyewa kedua |
| **Penyewa 3** | `penyewa3` | `password123` | Akun penyewa ketiga |

---

## 🎯 Pembagian Privilege & Fitur Minimal (Sesuai Tabel Soal 4a)

| Fitur | Penyewa | Petugas | Admin |
|---|:---:|:---:|:---:|
| **Daftar Akun Baru** | ✅ | - | - |
| **Login & Logout** | ✅ | ✅ | ✅ |
| **Melihat Jadwal & Slot Kosong** | ✅ | ✅ | - |
| **Membuat Booking Lapangan** | ✅ | ✅ *(atas nama penyewa)* | - |
| **Melihat Riwayat & Batalkan Sendiri** | ✅ | - | - |
| **Melihat & Mencetak Bukti Booking** | ✅ | ✅ | - |
| **Konfirmasi Pembayaran & Tandai Selesai** | - | ✅ | - |
| **Kelola Jenis Lapangan, Lapangan, & Tarif** | - | - | ✅ |
| **Kelola Data User (Penyewa, Petugas, Admin)** | - | - | ✅ |
| **Rekap Pendapatan & Ekspor (Excel & PDF)** | - | - | ✅ |
| **Melihat Rekam Jejak Audit Log** | - | - | ✅ |

### Fitur Tambahan (Bonus Nilai Maksimal):
- **Dashboard Khusus Penyewa**: Ringkasan booking aktif, booking menunggu pembayaran, dan akses cepat sewa lapangan.
- **Beranda Publik (Landing Page)**: Pengunjung umum dapat melihat profil fasilitas dan katalog semua jenis lapangan.
- **Jadwal 7 Hari (Mingguan)**: Tampilan visual jadwal mingguan untuk memantau slot kosong per hari.
- **Unduh PDF Bukti Booking**: Bukti reservasi dapat langsung diunduh sebagai berkas PDF resmi selain fungsi cetak browser.
- **Pencarian, Pengurutan, & Pagination di Server (LIMIT)**: Halaman tetap ringan dan cepat bahkan dengan ribuan data.
