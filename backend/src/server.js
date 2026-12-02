const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const authRoutes = require('./routes/authRoutes');
const jenisLapanganRoutes = require('./routes/jenisLapanganRoutes');
const lapanganRoutes = require('./routes/lapanganRoutes');
const tarifRoutes = require('./routes/tarifRoutes');
const userRoutes = require('./routes/userRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const laporanRoutes = require('./routes/laporanRoutes');
const auditLogRoutes = require('./routes/auditLogRoutes');

const app = express();
const PORT = Number(process.env.PORT || 5000);

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(',') : '*',
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', app: 'SPORTRENT API', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/jenis-lapangan', jenisLapanganRoutes);
app.use('/api/lapangan', lapanganRoutes);
app.use('/api/tarif', tarifRoutes);
app.use('/api/users', userRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/laporan', laporanRoutes);
app.use('/api/audit-log', auditLogRoutes);

// Sajikan static frontend build jika tersedia
const distPath = path.join(__dirname, '../../frontend/dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    return res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  if (err && err.message) {
    return res.status(400).json({ message: err.message });
  }
  return res.status(500).json({ message: 'Terjadi kesalahan internal server.' });
});

app.listen(PORT, () => {
  console.log(`SPORTRENT API berjalan pada http://localhost:${PORT}`);
});
