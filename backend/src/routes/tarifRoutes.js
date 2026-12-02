const express = require('express');
const router = express.Router();
const { getAllTarif, createTarif, updateTarif, deleteTarif } = require('../controllers/tarifController');
const { authenticate, authorizeRoles } = require('../middleware/authMiddleware');

router.get('/', authenticate, getAllTarif);
router.post('/', authenticate, authorizeRoles('admin'), createTarif);
router.put('/:id', authenticate, authorizeRoles('admin'), updateTarif);
router.delete('/:id', authenticate, authorizeRoles('admin'), deleteTarif);

module.exports = router;
