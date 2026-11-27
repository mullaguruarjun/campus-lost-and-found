const express = require('express');
const mongoose = require('mongoose');

const router = express.Router();

/** GET /api/health — readiness probe. Works with or without the database. */
router.get('/', (req, res) => {
  const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  const dbState = states[mongoose.connection.readyState] || 'unknown';

  res.json({
    success: true,
    data: {
      status: 'ok',
      db: dbState,
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      version: require('../../package.json').version,
    },
  });
});

module.exports = router;
