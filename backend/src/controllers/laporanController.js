const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const pool = require('../config/database');
const { catatAuditLog } = require('../utils/auditLogger');

function formatRupiah(amount) {
  return `Rp ${Number(amount || 0).toLocaleString('id-ID')}`;
}

async function getDashboardAdmin(_req, res) {
  try {
    const [[lapanganStat]] = await pool.query(
      "SELECT COUNT(*) AS total, SUM(CASE WHEN status='tersedia' THEN 1 ELSE 0 END) AS tersedia FROM lapangan"
    );
    const [[userStat]] = await pool.query('SELECT COUNT(*) AS total FROM users');
    const [[bookingStat]] = await pool.query(
      `SELECT COUNT(*) AS total_booking,
              COALESCE(SUM(CASE WHEN status IN ('dibayar','selesai') THEN total_biaya ELSE 0 END), 0) AS total_pendapatan
       FROM booking`
    );

    return res.json({
      stats: {
        total_lapangan: Number(lapanganStat.total || 0),
        lapangan_tersedia: Number(lapanganStat.tersedia || 0),
        total_user: Number(userStat.total || 0),
        total_booking: Number(bookingStat.total_booking || 0),
        total_pendapatan: Number(bookingStat.total_pendapatan || 0),
      },
    });
  } catch (err) {
    console.error('getDashboardAdmin error:', err);
    return res.status(500).json({ message: 'Gagal memuat statistik dashboard.' });
  }
}

async function queryRekapData(startDate, endDate, jenisId) {
  const conditions = [];
  const params = [];

  if (startDate && endDate) {
    conditions.push('b.tanggal BETWEEN ? AND ?');
    params.push(startDate, endDate);
  } else if (startDate) {
    conditions.push('b.tanggal >= ?');
    params.push(startDate);
  } else if (endDate) {
    conditions.push('b.tanggal <= ?');
    params.push(endDate);
  }

  const bookingFilter = conditions.length ? `AND ${conditions.join(' AND ')}` : '';

  const fieldConds = [];
  const fieldParams = [];
  if (jenisId) {
    fieldConds.push('l.jenis_id = ?');
    fieldParams.push(jenisId);
  }
  const fieldWhere = fieldConds.length ? `WHERE ${fieldConds.join(' AND ')}` : '';

  const [rows] = await pool.query(
    `SELECT l.id AS lapangan_id,
            l.nama AS nama_lapangan,
            jl.nama AS kategori,
            COUNT(b.id) AS total_booking,
            COALESCE(SUM(b.durasi_jam), 0) AS total_jam,
            COALESCE(SUM(CASE WHEN DAYOFWEEK(b.tanggal) BETWEEN 2 AND 6 THEN b.total_biaya ELSE 0 END), 0) AS pendapatan_weekday,
            COALESCE(SUM(CASE WHEN DAYOFWEEK(b.tanggal) IN (1, 7) THEN b.total_biaya ELSE 0 END), 0) AS pendapatan_weekend,
            COALESCE(SUM(b.total_biaya), 0) AS total_pendapatan
     FROM lapangan l
     JOIN jenis_lapangan jl ON jl.id = l.jenis_id
     LEFT JOIN booking b
       ON b.lapangan_id = l.id
       AND b.status IN ('dibayar', 'selesai')
       ${bookingFilter}
     ${fieldWhere}
     GROUP BY l.id, l.nama, jl.nama
     ORDER BY total_pendapatan DESC, l.id ASC`,
    [...params, ...fieldParams]
  );

  const summary = rows.reduce(
    (acc, r) => {
      acc.total_transaksi += Number(r.total_booking);
      acc.total_jam += Number(r.total_jam);
      acc.total_weekday += Number(r.pendapatan_weekday);
      acc.total_weekend += Number(r.pendapatan_weekend);
      acc.total_pendapatan += Number(r.total_pendapatan);
      return acc;
    },
    { total_transaksi: 0, total_jam: 0, total_weekday: 0, total_weekend: 0, total_pendapatan: 0 }
  );

  return { rows, summary };
}

async function getRekapPendapatan(req, res) {
  try {
    const { start_date, end_date, jenis_id } = req.query;
    const { rows, summary } = await queryRekapData(start_date, end_date, jenis_id);
    return res.json({ data: rows, summary });
  } catch (err) {
    console.error('getRekapPendapatan error:', err);
    return res.status(500).json({ message: 'Gagal memuat rekap pendapatan.' });
  }
}

async function exportRekapExcel(req, res) {
  try {
    const { start_date, end_date, jenis_id } = req.query;
    const { rows, summary } = await queryRekapData(start_date, end_date, jenis_id);

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Rekap Pendapatan');

    sheet.mergeCells('A1:H1');
    sheet.getCell('A1').value = 'LAPORAN REKAP PENDAPATAN SPORTRENT';
    sheet.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FF006B44' } };

    sheet.mergeCells('A2:H2');
    sheet.getCell('A2').value = `Periode: ${start_date || 'Semua'} s/d ${end_date || 'Semua'}`;
    sheet.getCell('A2').font = { size: 10, color: { argb: 'FF475569' } };

    sheet.addRow([]);
    const headerRow = sheet.addRow([
      'No',
      'Nama Lapangan',
      'Kategori',
      'Total Booking',
      'Total Jam',
      'Pendapatan Weekday',
      'Pendapatan Weekend',
      'Total Pendapatan',
    ]);
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF006B44' } };
    });

    rows.forEach((r, idx) => {
      sheet.addRow([
        idx + 1,
        r.nama_lapangan,
        r.kategori,
        Number(r.total_booking),
        Number(r.total_jam),
        Number(r.pendapatan_weekday),
        Number(r.pendapatan_weekend),
        Number(r.total_pendapatan),
      ]);
    });

    const totalRow = sheet.addRow([
      '',
      'TOTAL KESELURUHAN',
      '',
      summary.total_transaksi,
      summary.total_jam,
      summary.total_weekday,
      summary.total_weekend,
      summary.total_pendapatan,
    ]);
    totalRow.font = { bold: true };

    sheet.columns.forEach((col, i) => {
      col.width = i === 1 ? 26 : i === 0 ? 6 : 18;
      if (i >= 5) col.numFmt = '"Rp "#,##0';
    });

    await catatAuditLog(pool, {
      userId: req.user.id,
      aksi: 'ekspor',
      keterangan: `Ekspor Laporan Pendapatan format Excel (${start_date || 'semua'} - ${end_date || 'semua'})`,
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Rekap-Pendapatan-SPORTRENT.xlsx"');
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('exportRekapExcel error:', err);
    return res.status(500).json({ message: 'Gagal mengekspor laporan Excel.' });
  }
}

async function exportRekapPdf(req, res) {
  try {
    const { start_date, end_date, jenis_id } = req.query;
    const { rows, summary } = await queryRekapData(start_date, end_date, jenis_id);

    await catatAuditLog(pool, {
      userId: req.user.id,
      aksi: 'ekspor',
      keterangan: `Ekspor Laporan Pendapatan format PDF (${start_date || 'semua'} - ${end_date || 'semua'})`,
    });

    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="Rekap-Pendapatan-SPORTRENT.pdf"');
    doc.pipe(res);

    doc.fillColor('#006B44').fontSize(16).font('Helvetica-Bold').text('SPORTRENT - LAPORAN REKAP PENDAPATAN');
    doc.fillColor('#475569').fontSize(10).font('Helvetica').text(
      `Periode: ${start_date || 'Semua'} s/d ${end_date || 'Semua'}  |  Dicetak: ${new Date().toLocaleString('id-ID')}`
    );
    doc.moveDown(1);

    const cols = [
      { label: 'No', x: 36, w: 30 },
      { label: 'Nama Lapangan', x: 70, w: 170 },
      { label: 'Kategori', x: 245, w: 95 },
      { label: 'Booking', x: 345, w: 65 },
      { label: 'Total Jam', x: 415, w: 65 },
      { label: 'Weekday', x: 485, w: 100 },
      { label: 'Weekend', x: 590, w: 100 },
      { label: 'Total', x: 695, w: 110 },
    ];

    let y = doc.y;
    doc.rect(36, y, doc.page.width - 72, 24).fill('#006B44');
    doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
    cols.forEach((c) => doc.text(c.label, c.x, y + 7, { width: c.w }));
    y += 28;

    doc.font('Helvetica').fontSize(9);
    rows.forEach((r, idx) => {
      if (y > doc.page.height - 60) {
        doc.addPage();
        y = 36;
      }
      if (idx % 2 === 1) {
        doc.rect(36, y - 3, doc.page.width - 72, 20).fill('#F8FAFC');
      }
      doc.fillColor('#0F172A');
      doc.text(String(idx + 1), cols[0].x, y, { width: cols[0].w });
      doc.text(r.nama_lapangan, cols[1].x, y, { width: cols[1].w });
      doc.text(r.kategori, cols[2].x, y, { width: cols[2].w });
      doc.text(`${r.total_booking} Sesi`, cols[3].x, y, { width: cols[3].w });
      doc.text(`${r.total_jam} Jam`, cols[4].x, y, { width: cols[4].w });
      doc.text(formatRupiah(r.pendapatan_weekday), cols[5].x, y, { width: cols[5].w });
      doc.text(formatRupiah(r.pendapatan_weekend), cols[6].x, y, { width: cols[6].w });
      doc.font('Helvetica-Bold').fillColor('#006B44').text(formatRupiah(r.total_pendapatan), cols[7].x, y, { width: cols[7].w });
      doc.font('Helvetica');
      y += 22;
    });

    doc.rect(36, y + 4, doc.page.width - 72, 26).fill('#ECFDF5');
    doc.fillColor('#006B44').font('Helvetica-Bold').fontSize(9.5);
    doc.text('TOTAL KESELURUHAN', cols[1].x, y + 11);
    doc.text(`${summary.total_transaksi} Sesi`, cols[3].x, y + 11);
    doc.text(`${summary.total_jam} Jam`, cols[4].x, y + 11);
    doc.text(formatRupiah(summary.total_weekday), cols[5].x, y + 11);
    doc.text(formatRupiah(summary.total_weekend), cols[6].x, y + 11);
    doc.text(formatRupiah(summary.total_pendapatan), cols[7].x, y + 11);

    doc.end();
  } catch (err) {
    console.error('exportRekapPdf error:', err);
    return res.status(500).json({ message: 'Gagal mengekspor laporan PDF.' });
  }
}

module.exports = {
  getDashboardAdmin,
  getRekapPendapatan,
  exportRekapExcel,
  exportRekapPdf,
};
