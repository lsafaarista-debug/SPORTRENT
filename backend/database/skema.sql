-- =============================================================================
-- SKEMA DATABASE APLIKASI PENYEWAAN LAPANGAN (SPORTRENT)
-- Sesuai Gambar Kerja Bagian III (6 Tabel: users, jenis_lapangan, lapangan, tarif, booking, audit_log)
-- =============================================================================

CREATE DATABASE IF NOT EXISTS sportrent_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE sportrent_db;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS audit_log;
DROP TABLE IF EXISTS booking;
DROP TABLE IF EXISTS tarif;
DROP TABLE IF EXISTS lapangan;
DROP TABLE IF EXISTS jenis_lapangan;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

-- 1. Tabel users
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('penyewa', 'petugas', 'admin') NOT NULL DEFAULT 'penyewa',
  no_hp VARCHAR(15) NOT NULL,
  status ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Tabel jenis_lapangan
CREATE TABLE jenis_lapangan (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(50) NOT NULL UNIQUE,
  keterangan VARCHAR(255) NULL
) ENGINE=InnoDB;

-- 3. Tabel lapangan
CREATE TABLE lapangan (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(50) NOT NULL,
  jenis_id INT NOT NULL,
  gambar VARCHAR(255) NULL,
  jam_buka TIME NOT NULL DEFAULT '07:00:00',
  jam_tutup TIME NOT NULL DEFAULT '23:00:00',
  jam_mulai_lampu TIME NOT NULL DEFAULT '17:00:00',
  status ENUM('tersedia', 'perawatan', 'nonaktif') NOT NULL DEFAULT 'tersedia',
  CONSTRAINT fk_lapangan_jenis
    FOREIGN KEY (jenis_id) REFERENCES jenis_lapangan(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 4. Tabel tarif
CREATE TABLE tarif (
  id INT AUTO_INCREMENT PRIMARY KEY,
  lapangan_id INT NOT NULL,
  tipe_hari ENUM('weekday', 'weekend') NOT NULL,
  pakai_lampu TINYINT(1) NOT NULL DEFAULT 0,
  harga_per_jam DECIMAL(10,0) NOT NULL,
  UNIQUE KEY uq_tarif_lapangan_hari_lampu (lapangan_id, tipe_hari, pakai_lampu),
  CONSTRAINT fk_tarif_lapangan
    FOREIGN KEY (lapangan_id) REFERENCES lapangan(id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- 5. Tabel booking
CREATE TABLE booking (
  id INT AUTO_INCREMENT PRIMARY KEY,
  kode_booking VARCHAR(20) NOT NULL UNIQUE,
  user_id INT NOT NULL,
  lapangan_id INT NOT NULL,
  tanggal DATE NOT NULL,
  jam_mulai TIME NOT NULL,
  jam_selesai TIME NOT NULL,
  durasi_jam INT NOT NULL,
  total_biaya DECIMAL(10,0) NOT NULL,
  status ENUM('menunggu_pembayaran', 'dibayar', 'selesai', 'dibatalkan') NOT NULL DEFAULT 'menunggu_pembayaran',
  dibuat_oleh INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_booking_lapangan_tanggal (lapangan_id, tanggal),
  INDEX idx_booking_user (user_id),
  INDEX idx_booking_status (status),
  CONSTRAINT fk_booking_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_booking_lapangan
    FOREIGN KEY (lapangan_id) REFERENCES lapangan(id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_booking_dibuat_oleh
    FOREIGN KEY (dibuat_oleh) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- 6. Tabel audit_log
CREATE TABLE audit_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  aksi ENUM('login', 'booking', 'bayar', 'batal', 'ekspor') NOT NULL,
  booking_id INT NULL,
  keterangan VARCHAR(255) NULL,
  waktu TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_waktu (waktu),
  INDEX idx_audit_aksi (aksi),
  CONSTRAINT fk_audit_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_audit_booking
    FOREIGN KEY (booking_id) REFERENCES booking(id)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;
