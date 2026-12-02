function parseTimeToHour(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const parts = timeStr.trim().split(':');
  if (parts.length < 2) return null;
  const hour = Number(parts[0]);
  const minute = Number(parts[1]);
  const second = parts[2] !== undefined ? Number(parts[2]) : 0;
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    !Number.isInteger(second) ||
    hour < 0 ||
    hour > 24 ||
    minute !== 0 ||
    second !== 0
  ) {
    return null;
  }
  return hour;
}

function formatHourToTime(hour) {
  return `${String(hour).padStart(2, '0')}:00:00`;
}

function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTipeHari(tanggalStr) {
  const date = new Date(`${tanggalStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  const day = date.getDay(); // 0 = Minggu, 6 = Sabtu
  return day === 0 || day === 6 ? 'weekend' : 'weekday';
}

/**
 * Menghitung durasi (jam) dan total biaya booking per slot jam
 * berdasarkan tipe hari (weekday/weekend) dan jam mulai lampu.
 */
async function hitungBiayaBooking(conn, lapangan, tanggal, jamMulai, jamSelesai) {
  const startHour = parseTimeToHour(jamMulai);
  const endHour = parseTimeToHour(jamSelesai);
  const openHour = parseTimeToHour(lapangan.jam_buka);
  const closeHour = parseTimeToHour(lapangan.jam_tutup);
  const lampStartHour = parseTimeToHour(lapangan.jam_mulai_lampu);

  if (startHour === null || endHour === null) {
    throw { status: 400, message: 'Jam mulai dan jam selesai harus berupa jam bulat (contoh: 08:00, 17:00).' };
  }
  if (startHour >= endHour) {
    throw { status: 400, message: 'Jam selesai harus lebih besar dari jam mulai.' };
  }
  if (startHour < openHour || endHour > closeHour) {
    throw {
      status: 400,
      message: `Jadwal di luar jam operasional lapangan (${lapangan.jam_buka.slice(0, 5)} - ${lapangan.jam_tutup.slice(0, 5)}).`,
    };
  }

  const tipeHari = getTipeHari(tanggal);
  if (!tipeHari) {
    throw { status: 400, message: 'Format tanggal booking tidak valid.' };
  }

  const [tarifRows] = await conn.query(
    'SELECT pakai_lampu, harga_per_jam FROM tarif WHERE lapangan_id = ? AND tipe_hari = ?',
    [lapangan.id, tipeHari]
  );

  const tarifMap = new Map();
  for (const row of tarifRows) {
    tarifMap.set(Number(row.pakai_lampu), Number(row.harga_per_jam));
  }

  const rincian = [];
  let totalBiaya = 0;

  for (let h = startHour; h < endHour; h += 1) {
    const pakaiLampu = h >= lampStartHour ? 1 : 0;
    const harga = tarifMap.get(pakaiLampu);

    if (harga === undefined) {
      const labelLampu = pakaiLampu === 1 ? 'malam (dengan lampu)' : 'siang (tanpa lampu)';
      throw {
        status: 400,
        message: `Tarif ${tipeHari} ${labelLampu} untuk ${lapangan.nama} belum diatur oleh admin.`,
      };
    }

    totalBiaya += harga;
    rincian.push({
      slot: `${String(h).padStart(2, '0')}:00 - ${String(h + 1).padStart(2, '0')}:00`,
      tipe_hari: tipeHari,
      pakai_lampu: pakaiLampu,
      harga_per_jam: harga,
    });
  }

  return {
    durasiJam: endHour - startHour,
    totalBiaya,
    tipeHari,
    rincian,
    jamMulaiFormatted: formatHourToTime(startHour),
    jamSelesaiFormatted: formatHourToTime(endHour),
  };
}

/**
 * Mengecek apakah terdapat booking lain yang bentrok pada lapangan dan tanggal yang sama.
 * Menggunakan SELECT ... FOR UPDATE saat dijalankan di dalam transaksi MySQL.
 */
async function cekJadwalBentrok(conn, lapanganId, tanggal, jamMulai, jamSelesai) {
  const [conflicts] = await conn.query(
    `SELECT id, kode_booking, jam_mulai, jam_selesai, status
     FROM booking
     WHERE lapangan_id = ?
       AND tanggal = ?
       AND status <> 'dibatalkan'
       AND jam_mulai < ?
       AND jam_selesai > ?
     FOR UPDATE`,
    [lapanganId, tanggal, jamSelesai, jamMulai]
  );

  return conflicts;
}

module.exports = {
  parseTimeToHour,
  formatHourToTime,
  getTodayDateString,
  getTipeHari,
  hitungBiayaBooking,
  cekJadwalBentrok,
};
