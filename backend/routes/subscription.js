// backend/routes/subscription.js

const express = require('express');
const router  = express.Router();          // ← THIS was missing
const db      = require('../db');
const authenticateToken = require('../middleware/auth');
const checkSubscription      = require('../middleware/checkSubscription');

// ADD THESE to diagnose:
console.log('authenticateToken:', typeof authenticateToken);
console.log('checkSubscription:', typeof checkSubscription);

// GET /api/subscription/status
router.get('/status', authenticateToken, checkSubscription, (req, res) => {
  res.json({
    success: true,
    data: req.subscription
  });
});

// POST /api/subscription/renew
router.post('/renew', authenticateToken, require('../middleware/rbac')('admin'), require('../billing').changePlan);

module.exports = router;
