const jwt = require('jsonwebtoken');
const { get } = require('../db');

async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;

    if (!token) {
      return res.status(401).json({ message: 'No se encontró token de autenticación.' });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await get(
      `SELECT users.id, users.name, users.username, users.email, users.active,
              roles.name AS role_name, roles.id AS role_id
       FROM users
       INNER JOIN roles ON roles.id = users.role_id
       WHERE users.id = ?`,
      [payload.sub]
    );

    if (!user || user.active !== 1) {
      return res.status(401).json({ message: 'Usuario no válido o inactivo.' });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Sesión inválida o expirada.' });
  }
}

function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'No autenticado.' });
    }

    if (req.user.role_name === 'Administrador' || allowedRoles.includes(req.user.role_name)) {
      return next();
    }

    return res.status(403).json({ message: 'No tienes permisos para realizar esta acción.' });
  };
}

function requireAdmin(req, res, next) {
  if (req.user?.role_name === 'Administrador') return next();
  return res.status(403).json({ message: 'Solo el administrador puede realizar esta acción.' });
}

module.exports = {
  authenticate,
  requireRoles,
  requireAdmin
};
