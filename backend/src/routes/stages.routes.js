const express = require('express');
const { all, get, run } = require('../db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errors');

const router = express.Router();

function parseRequirement(row) {
  let options = [];
  try {
    options = row.options_json ? JSON.parse(row.options_json) : [];
  } catch (_) {
    options = [];
  }
  return { ...row, required: row.required === 1, active: row.active === 1, options };
}

router.get('/', authenticate, asyncHandler(async (req, res) => {
  const stages = await all(
    `SELECT stages.id, stages.stage_order, stages.name, stages.description, stages.active,
            roles.id AS responsible_role_id, roles.name AS responsible_role
     FROM stages
     INNER JOIN roles ON roles.id = stages.responsible_role_id
     ORDER BY stages.stage_order ASC`
  );

  const requirements = await all('SELECT * FROM requirements ORDER BY id ASC');
  const groupedRequirements = requirements.reduce((acc, row) => {
    acc[row.stage_id] = acc[row.stage_id] || [];
    acc[row.stage_id].push(parseRequirement(row));
    return acc;
  }, {});

  res.json({
    stages: stages.map((stage) => ({
      ...stage,
      active: stage.active === 1,
      requirements: groupedRequirements[stage.id] || []
    }))
  });
}));

router.post('/', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const { stage_order, name, description = '', responsible_role_id } = req.body;
  if (!name || !responsible_role_id) {
    return res.status(400).json({ message: 'Nombre y rol responsable son obligatorios.' });
  }

  const role = await get('SELECT id FROM roles WHERE id = ?', [responsible_role_id]);
  if (!role) return res.status(400).json({ message: 'Rol responsable no válido.' });

  let order = Number(stage_order);
  if (!order) {
    const maxOrder = await get('SELECT MAX(stage_order) AS maxOrder FROM stages');
    order = (maxOrder.maxOrder || 0) + 1;
  }

  const result = await run(
    `INSERT INTO stages (stage_order, name, description, responsible_role_id)
     VALUES (?, ?, ?, ?)`,
    [order, name.trim(), description.trim(), responsible_role_id]
  );

  const patients = await all('SELECT id FROM patients');
  for (const patient of patients) {
    await run(
      'INSERT OR IGNORE INTO patient_stage_reviews (patient_id, stage_id) VALUES (?, ?)',
      [patient.id, result.id]
    );
  }

  const created = await get('SELECT * FROM stages WHERE id = ?', [result.id]);
  res.status(201).json({ stage: created });
}));

router.put('/:id', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { stage_order, name, description = '', responsible_role_id, active = true } = req.body;

  const current = await get('SELECT id FROM stages WHERE id = ?', [id]);
  if (!current) return res.status(404).json({ message: 'Etapa no encontrada.' });

  await run(
    `UPDATE stages
     SET stage_order = ?, name = ?, description = ?, responsible_role_id = ?, active = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [Number(stage_order), name.trim(), description.trim(), responsible_role_id, active ? 1 : 0, id]
  );

  const updated = await get('SELECT * FROM stages WHERE id = ?', [id]);
  res.json({ stage: updated });
}));

router.post('/:stageId/requirements', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const { stageId } = req.params;
  const { label, field_type = 'checkbox', required = true, options = [] } = req.body;

  const stage = await get('SELECT id FROM stages WHERE id = ?', [stageId]);
  if (!stage) return res.status(404).json({ message: 'Etapa no encontrada.' });
  if (!label) return res.status(400).json({ message: 'El nombre del requisito es obligatorio.' });
  if (!['checkbox', 'text', 'textarea', 'select'].includes(field_type)) {
    return res.status(400).json({ message: 'Tipo de campo no válido.' });
  }

  const result = await run(
    `INSERT INTO requirements (stage_id, label, field_type, required, options_json)
     VALUES (?, ?, ?, ?, ?)`,
    [stageId, label.trim(), field_type, required ? 1 : 0, field_type === 'select' ? JSON.stringify(options) : null]
  );

  const created = await get('SELECT * FROM requirements WHERE id = ?', [result.id]);
  res.status(201).json({ requirement: parseRequirement(created) });
}));

router.put('/requirements/:id', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { label, field_type, required = true, options = [], active = true } = req.body;

  const current = await get('SELECT id FROM requirements WHERE id = ?', [id]);
  if (!current) return res.status(404).json({ message: 'Requisito no encontrado.' });

  await run(
    `UPDATE requirements
     SET label = ?, field_type = ?, required = ?, options_json = ?, active = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [label.trim(), field_type, required ? 1 : 0, field_type === 'select' ? JSON.stringify(options) : null, active ? 1 : 0, id]
  );

  const updated = await get('SELECT * FROM requirements WHERE id = ?', [id]);
  res.json({ requirement: parseRequirement(updated) });
}));

module.exports = router;
