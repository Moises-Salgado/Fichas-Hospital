const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { get } = require('../db');
const { authenticate } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errors');

const router = express.Router();

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    role_id: user.role_id,
    role_name: user.role_name
  };
}

router.post('/login', asyncHandler(async (req, res) => {
  const { identifier, password } = req.body;

  if (!identifier || !password) {
    return res.status(400).json({ message: 'Debes ingresar usuario/correo y contraseña.' });
  }

  const user = await get(
    `SELECT users.*, roles.name AS role_name
     FROM users
     INNER JOIN roles ON roles.id = users.role_id
     WHERE LOWER(users.email) = LOWER(?) OR LOWER(users.username) = LOWER(?)`,
    [identifier, identifier]
  );

  if (!user || user.active !== 1) {
    return res.status(401).json({ message: 'Credenciales inválidas.' });
  }

  const validPassword = await bcrypt.compare(password, user.password_hash);
  if (!validPassword) {
    return res.status(401).json({ message: 'Credenciales inválidas.' });
  }

  const token = jwt.sign(
    { sub: user.id, role: user.role_name },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
  );

  res.json({ token, user: publicUser(user) });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  res.json({ user: publicUser(req.user) });
}));

module.exports = router;
