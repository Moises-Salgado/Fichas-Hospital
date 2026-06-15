const express = require('express');
const bcrypt = require('bcryptjs');
const { all, get, run } = require('../db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errors');

const router = express.Router();

function publicUserSelect() {
  return `SELECT users.id, users.name, users.username, users.email, users.active,
            users.created_at, users.updated_at, roles.id AS role_id, roles.name AS role_name,
            CASE WHEN (
              (SELECT COUNT(*) FROM patients WHERE created_by = users.id) +
              (SELECT COUNT(*) FROM patient_stage_reviews WHERE reviewed_by = users.id) +
              (SELECT COUNT(*) FROM patient_requirement_values WHERE updated_by = users.id) +
              (SELECT COUNT(*) FROM audit_logs WHERE user_id = users.id)
            ) > 0 THEN 1 ELSE 0 END AS has_history
     FROM users
     INNER JOIN roles ON roles.id = users.role_id`;
}

function normalizeUserInput(body) {
  return {
    name: String(body.name || '').trim(),
    username: String(body.username || '').trim(),
    email: String(body.email || '').trim().toLowerCase(),
    password: String(body.password || ''),
    role_id: Number(body.role_id),
    active: body.active ? 1 : 0
  };
}

async function getPublicUserById(id) {
  return get(`${publicUserSelect()} WHERE users.id = ?`, [id]);
}

async function validateRole(roleId) {
  return get('SELECT id, name FROM roles WHERE id = ?', [roleId]);
}

async function findUserConflict({ username, email, excludeId = 0 }) {
  return get(
    `SELECT username, email
     FROM users
     WHERE id != ? AND (LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?))
     LIMIT 1`,
    [excludeId, username, email]
  );
}

function duplicateUserMessage(conflict, { username, email }) {
  if (!conflict) return null;
  if (conflict.email.toLowerCase() === email.toLowerCase()) {
    return 'No se puede guardar el usuario, porque ya hay uno con ese correo registrado.';
  }
  if (conflict.username.toLowerCase() === username.toLowerCase()) {
    return 'No se puede guardar el usuario, porque ya hay uno con ese nombre de usuario registrado.';
  }
  return 'No se puede guardar el usuario, porque ya existe una cuenta con esos datos.';
}

async function userHasClinicalHistory(userId) {
  const references = await get(
    `SELECT
      (SELECT COUNT(*) FROM patients WHERE created_by = ?) +
      (SELECT COUNT(*) FROM patient_stage_reviews WHERE reviewed_by = ?) +
      (SELECT COUNT(*) FROM patient_requirement_values WHERE updated_by = ?) +
      (SELECT COUNT(*) FROM audit_logs WHERE user_id = ?) AS count`,
    [userId, userId, userId, userId]
  );

  return references.count > 0;
}

router.get('/', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const users = await all(`${publicUserSelect()} ORDER BY users.created_at DESC`);
  res.json({ users });
}));

router.post('/', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const { name, username, email, password, role_id, active } = normalizeUserInput({
    ...req.body,
    active: req.body.active ?? 1
  });

  if (!name || !username || !email || !password || !role_id) {
    return res.status(400).json({ message: 'Nombre, usuario, correo, contraseña y rol son obligatorios.' });
  }

  if (password.length < 8) {
    return res.status(400).json({ message: 'La contraseña debe tener al menos 8 caracteres.' });
  }

  const role = await validateRole(role_id);
  if (!role) {
    return res.status(400).json({ message: 'Rol no válido.' });
  }

  const conflict = await findUserConflict({ username, email });
  const conflictMessage = duplicateUserMessage(conflict, { username, email });
  if (conflictMessage) {
    return res.status(400).json({ message: conflictMessage });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const result = await run(
    `INSERT INTO users (name, username, email, password_hash, role_id, active)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [name, username, email, passwordHash, role_id, active]
  );

  const created = await getPublicUserById(result.id);
  res.status(201).json({ user: created });
}));

router.put('/:id', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const userId = Number(req.params.id);
  const { name, username, email, password, role_id, active } = normalizeUserInput({
    ...req.body,
    active: req.body.active ?? 1
  });

  const current = await getPublicUserById(userId);
  if (!current) {
    return res.status(404).json({ message: 'Usuario no encontrado.' });
  }

  if (!name || !username || !email || !role_id) {
    return res.status(400).json({ message: 'Nombre, usuario, correo y rol son obligatorios.' });
  }

  if (password && password.length < 8) {
    return res.status(400).json({ message: 'La contraseña debe tener al menos 8 caracteres.' });
  }

  const role = await validateRole(role_id);
  if (!role) {
    return res.status(400).json({ message: 'Rol no válido.' });
  }

  const conflict = await findUserConflict({ username, email, excludeId: userId });
  const conflictMessage = duplicateUserMessage(conflict, { username, email });
  if (conflictMessage) {
    return res.status(400).json({ message: conflictMessage });
  }

  if (userId === req.user.id && (active !== 1 || role.name !== 'Administrador')) {
    return res.status(400).json({ message: 'No puedes desactivar tu propia cuenta ni quitarte el rol administrador.' });
  }

  if (password) {
    const passwordHash = await bcrypt.hash(password, 10);
    await run(
      `UPDATE users
       SET name = ?, username = ?, email = ?, password_hash = ?, role_id = ?, active = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [name, username, email, passwordHash, role_id, active, userId]
    );
  } else {
    await run(
      `UPDATE users
       SET name = ?, username = ?, email = ?, role_id = ?, active = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [name, username, email, role_id, active, userId]
    );
  }

  const updated = await getPublicUserById(userId);
  res.json({ user: updated });
}));

router.delete('/:id', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const userId = Number(req.params.id);

  if (userId === req.user.id) {
    return res.status(400).json({ message: 'No puedes eliminar tu propia cuenta.' });
  }

  const current = await getPublicUserById(userId);
  if (!current) {
    return res.status(404).json({ message: 'Usuario no encontrado.' });
  }

  if (await userHasClinicalHistory(userId)) {
    await run('UPDATE users SET active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [userId]);
    return res.json({ message: 'El usuario tiene historial clínico asociado; fue desactivado para conservar la trazabilidad.' });
  }

  await run('DELETE FROM users WHERE id = ?', [userId]);
  res.json({ message: 'Usuario eliminado correctamente.' });
}));

module.exports = router;
