const express = require('express');
const { all } = require('../db');
const { authenticate } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errors');

const router = express.Router();

router.get('/', authenticate, asyncHandler(async (req, res) => {
  const roles = await all('SELECT id, name, description FROM roles ORDER BY name');
  res.json({ roles });
}));

module.exports = router;
