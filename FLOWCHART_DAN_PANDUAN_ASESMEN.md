# DOKUMEN FLOWCHART & PANDUAN ASESMEN KEJURUAN
## Aplikasi Penyewaan Lapangan Olahraga (SPORTRENT)
**SMKN 8 Malang — Uji Asesmen Kelas Industri RPL 2026/2027**

---

## 1. Soal No. 3: Flowchart & Deskripsi Singkat

### A. Flowchart Proses Login
```mermaid
flowchart TD
    Start([Mulai: Buka Halaman Login]) --> InputCred[Pengguna memasukkan Username & Password]
    InputCred --> ValidateEmpty{Apakah username & password diisi?}
    ValidateEmpty -- Tidak --> ShowErrEmpty[Tampilkan pesan error: Wajib diisi]
    ShowErrEmpty --> InputCred
    ValidateEmpty -- Ya --> SubmitAPI[Kirim Request POST /api/auth/login]
    SubmitAPI --> CheckUserDB{Cek User di Database MySQL}
    CheckUserDB -- User Tidak Ditemukan --> ShowErrAuth[Tampilkan: Username atau password salah]
    ShowErrAuth --> InputCred
    CheckUserDB -- Ditemukan --> CheckStatus{Apakah Status User Aktif?}
    CheckStatus -- Nonaktif --> ShowErrStatus[Tampilkan: Akun dinonaktifkan]
    ShowErrStatus --> InputCred
    CheckStatus -- Aktif --> VerifyHash{Verifikasi Password Hash via bcrypt}
    VerifyHash -- Tidak Cocok --> ShowErrAuth
    VerifyHash -- Cocok --> GenJWT[Generate JWT Token & Catat Audit Log Login]
    GenJWT --> SaveLocal[Simpan JWT & Data User di LocalStorage Browser]
    SaveLocal --> RoleCheck{Cek Role User}
    RoleCheck -- Penyewa --> NavPenyewa[Redirect ke /penyewa/dashboard]
    RoleCheck -- Petugas --> NavPetugas[Redirect ke /petugas/booking]
    RoleCheck -- Admin --> NavAdmin[Redirect ke /admin/dashboard]
    NavPenyewa --> End([Selesai])
    NavPetugas --> End
    NavAdmin --> End
```

#### Deskripsi Singkat Proses Login:
1. **Penginputan**: Pengguna menginput `username` dan `password` pada halaman `/login`. Tersedia juga tombol simulasi akun dummy untuk mempermudah pengujian.
2. **Validasi Frontend & Backend**: Sistem memeriksa kelengkapan data. Backend mencocokkan `username` di tabel `users`.
3. **Verifikasi Keamanan (Bcrypt)**: Password diverifikasi menggunakan fungsi `bcrypt.compare` terhadap hash password yang tersimpan aman di database.
4. **Pencatatan Audit**: Bila sukses, sistem mencatat riwayat login (user, role, IP address, waktu) ke tabel `audit_log`.
5. **Penerbitan Token & Navigasi Privilege**: Backend mengembalikan Json Web Token (JWT) yang disimpan di browser `localStorage`. Pengguna langsung diarahkan ke halaman utama sesuai role masing-masing:
   - **Penyewa**: `/penyewa/dashboard` (melihat ringkasan pesanan & akses sewa lapangan)
   - **Petugas**: `/petugas/booking` (daftar kasir, konfirmasi pembayaran, dan sewa atas nama penyewa)
   - **Admin**: `/admin/dashboard` (panel kendali statistik, master data lapangan, tarif, user, laporan, audit log).

---

### B. Flowchart Proses Booking (Dari Pilih Jadwal sampai Tersimpan)
```mermaid
flowchart TD
    StartB([Mulai: Buka Menu Jadwal & Booking]) --> SelectField[Pilih Lapangan Olahraga]
    SelectField --> SelectDate[Tentukan Tanggal Main]
    SelectDate --> FetchSlots[Sistem Memuat Slot Jam Operasional dari Jam Buka s/d Tutup]
    FetchSlots --> DisplaySlots[Tampilkan Slot Kosong warna Hijau & Terisi warna Merah]
    DisplaySlots --> ClickSlot[Penyewa / Petugas Memilih Jam Mulai & Jam Selesai]
    ClickSlot --> CalcAPI[Sistem Hitung Durasi & Biaya Otomatis via API /bookings/hitung]
    CalcAPI --> ApplyTarif[Terapkan Tarif: Weekday vs Weekend, Siang vs Malam/Lampu >17.00]
    ApplyTarif --> DisplayCalc[Tampilkan Rincian Jam, Biaya Per Slot, dan Total Estimasi]
    DisplayCalc --> SubmitBooking[Klik Tombol 'Buat Booking Sekarang']
    SubmitBooking --> CheckPastDate{Apakah Tanggal Main di Masa Lalu?}
    CheckPastDate -- Ya --> RejectPast[Tolak: Tanggal tidak boleh di masa lalu]
    CheckPastDate -- Tidak --> LockTx[Mulai Database Transaction: SELECT ... FOR UPDATE]
    LockTx --> CheckFieldStatus{Apakah Status Lapangan 'tersedia'?}
    CheckFieldStatus -- Tidak / Perawatan --> RejectField[Tolak: Lapangan sedang tidak tersedia]
    CheckFieldStatus -- Tersedia --> CheckBentrok{Cek Bentrok Jadwal di Tabel booking}
    CheckBentrok -- Jadwal Tumpang Tindih --> RollbackBentrok[Rollback Transaksi & Tolak Booking dengan Detail Konflik]
    CheckBentrok -- Bebas Bentrok --> InsertBooking[INSERT ke tabel booking: status 'menunggu_pembayaran']
    InsertBooking --> GenKode[Generate Kode Booking Resmi: #BK-xxx]
    GenKode --> LogAudit[INSERT ke tabel audit_log: aksi 'booking']
    LogAudit --> CommitTx[COMMIT Transaksi Basis Data]
    CommitTx --> ShowSuccess[Tampilkan Notifikasi Sukses & Tombol Cetak Bukti]
    ShowSuccess --> OpenBukti[Arahkan ke Halaman Bukti Booking /bukti/:id]
    OpenBukti --> EndB([Selesai])
```

#### Deskripsi Singkat Proses Booking:
1. **Pemilihan Lapangan & Tanggal**: Penyewa memilih lapangan (misal: Futsal Vinyl A, Mini Soccer Arena, dll.) dan tanggal main.
2. **Visualisasi Slot Jam (Harian & 7 Hari)**: Halaman menampilkan slot per jam dari jam buka hingga jam tutup, dengan penanda slot **Hijau (Kosong)** dan **Merah (Terisi)**.
3. **Kalkulasi Biaya Real-time**:
   - Sistem mendeteksi kategori hari: **Weekday** (Senin - Jumat) atau **Weekend** (Sabtu - Minggu).
   - Menghitung pemakaian lampu: **Siang tanpa lampu** (jam main $\le$ 17.00) dan **Malam memakai lampu** (jam main > 17.00).
   - Menghitung total durasi jam dan total biaya secara akurat.
4. **Pencegahan Jadwal Bentrok (Concurrency Safe)**:
   - Saat disubmit, sistem membuka transaksi database dengan mekanisme lock baris `FOR UPDATE`.
   - Menguji apakah lapangan dan tanggal tersebut telah terisi oleh booking lain yang berstatus `menunggu_pembayaran`, `dibayar`, atau `selesai` pada rentang jam yang tumpang tindih:
     $$\text{Bentrok jika: } (\text{jam\_mulai} < \text{jam\_selesai\_booking}) \text{ AND } (\text{jam\_selesai} > \text{jam\_mulai\_booking})$$
5. **Penyimpanan & Bukti Booking**:
   - Jika aman dari bentrok, data disimpan dengan status awal `menunggu_pembayaran`.
   - Kode booking otomatis dibuat dalam format `#BK-xxx`.
   - Aksi tercatat otomatis di `audit_log`.
   - Penyewa diarahkan ke halaman bukti booking resmi yang dapat dicetak via browser maupun diunduh langsung sebagai file **PDF**.

---

## 2. Panduan Presentasi Uji Asesmen (Soal No. 7)

### A. Peragaan 3 Alur Pengguna
1. **Alur Penyewa** (`penyewa1` / `penyewa2` / buat akun baru):
   - Daftar akun baru di `/register` (nama, username, nomor HP, password).
   - Login di `/login` sebagai penyewa.
   - Buka **Dashboard Penyewa**: lihat KPI booking dan klik **Sewa Lapangan**.
   - Buka **Jadwal & Booking**: pilih lapangan, klik slot kosong, lihat rincian tarif lampu & weekend, klik **Buat Booking Sekarang**.
   - Klik **Lihat Bukti Booking**: cetak halaman atau klik **Unduh PDF**.
   - Buka **Riwayat Booking**: klik tombol **Batalkan** pada booking yang masih berstatus `menunggu_pembayaran`.
2. **Alur Petugas** (`petugas`):
   - Login sebagai `petugas`.
   - Buka **Daftar Booking & Kasir** di `/petugas/booking`.
   - Cari kode booking penyewa (misal: `#BK-003`).
   - Klik tombol **Konfirmasi Bayar** (status berubah menjadi `dibayar`).
   - Setelah jadwal main selesai, klik tombol **Tandai Selesai** (status berubah menjadi `selesai`).
   - Buat booking langsung di loket atas nama penyewa melalui menu **Jadwal & Buat Booking**.
3. **Alur Admin** (`admin`):
   - Login sebagai `admin`.
   - Buka **Dashboard Admin**: pantau total lapangan, user, booking, dan omset pendapatan.
   - Buka **Data Lapangan**: kelola lapangan (nama, jenis, gambar, jam buka/tutup, jam lampu, status).
   - Buka **Data Tarif**: kelola tarif per jam weekday/weekend x lampu.
   - Buka **Data User**: buat akun petugas baru atau aktifkan/nonaktifkan user.
   - Buka **Laporan Pendapatan**: filter rentang tanggal, klik **Ekspor Excel** atau **Ekspor PDF**.
   - Buka **Audit Log**: periksa rekam jejak sistem (login, booking, bayar, batal, ekspor).

---

### B. Peragaan Booking Ditolak Sistem (Pembuktian Validasi)
Penguji akan meminta pembuktian bahwa sistem menolak kondisi yang tidak valid:
1. **Tolak Jadwal Bentrok**:
   - Lakukan booking pada lapangan A tanggal hari ini slot 18:00 - 20:00.
   - Buka tab lain atau coba booking kembali pada lapangan A, tanggal yang sama, slot 19:00 - 21:00.
   - **Hasil**: Sistem menampilkan pesan error penolakan: *"Jadwal bentrok! ... sudah dibooking (#BK-xxx)"*.
2. **Tolak Lapangan Berstatus Perawatan/Nonaktif**:
   - Pilih lapangan dengan status "perawatan" (contoh: *Tennis Hardcourt*).
   - **Hasil**: Tombol slot dinonaktifkan dan form menolak membuat booking.
3. **Tolak Tanggal Masa Lalu**:
   - Pilih tanggal kemarin.
   - **Hasil**: Sistem menolak: *"Tanggal booking tidak boleh di masa lalu"*.

---

### C. Kode Kunci yang Harus Ditunjukkan ke Penguji
1. **Pengecekan Jadwal Bentrok**:
   - Berkas: `backend/src/utils/bookingHelper.js` (fungsi `cekJadwalBentrok`)
   - Logika: `jam_mulai < jam_selesai_baru AND jam_selesai > jam_mulai_baru` dengan status selain `dibatalkan`.
2. **Perhitungan Tarif (Weekday/Weekend & Lampu)**:
   - Berkas: `backend/src/utils/bookingHelper.js` (fungsi `hitungBiayaBooking`)
   - Logika pemisahan tarif per jam: jika jam slot $\ge$ `jam_mulai_lampu` (17:00), tarif dihitung menggunakan `pakai_lampu = 1`, sebaliknya `0`.
3. **Integritas Transaksi & Audit Log**:
   - Berkas: `backend/src/controllers/bookingController.js` (menggunakan MySQL `beginTransaction()`, `FOR UPDATE`, `commit()`, `rollback()`, dan `catatAuditLog()`).
