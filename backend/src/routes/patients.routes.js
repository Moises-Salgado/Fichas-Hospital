const express = require('express');
const { all, get, run } = require('../db');
const { authenticate, requireRoles } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errors');
const { createAuditLog } = require('../utils/audit');

const router = express.Router();

function canHandleStage(user, stage) {
  return user.role_name === 'Administrador' || user.role_name === stage.responsible_role;
}

function canEditRequirements(user, patient, stage) {
  if (patient.current_status === 'Finalizado') return false;
  if (!canHandleStage(user, stage)) return false;
  return stage.stage_order === patient.current_stage_order || stage.stage_order === patient.current_stage_order - 1;
}

function canTakeStageAction(user, patient, stage) {
  if (patient.current_status === 'Finalizado') return false;
  return stage.stage_order === patient.current_stage_order && canHandleStage(user, stage);
}

function parseOptions(optionsJson) {
  try {
    return optionsJson ? JSON.parse(optionsJson) : [];
  } catch (_) {
    return [];
  }
}

function normalizeValue(value) {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value === null || value === undefined) return '';
  return String(value);
}

function isRequirementCompleted(requirement, value) {
  if (!requirement.required) return true;
  if (requirement.field_type === 'checkbox') return value === 'true' || value === true || value === 1 || value === '1';
  return String(value || '').trim().length > 0;
}

async function getStageWithRole(stageId) {
  return get(
    `SELECT stages.*, roles.name AS responsible_role
     FROM stages
     INNER JOIN roles ON roles.id = stages.responsible_role_id
     WHERE stages.id = ?`,
    [stageId]
  );
}

router.get('/', authenticate, asyncHandler(async (req, res) => {
  const { status, patient } = req.query;
  const conditions = [];
  const params = [];

  if (status) {
    conditions.push('patients.current_status = ?');
    params.push(status);
  }
  if (patient) {
    conditions.push('(LOWER(patients.full_name) LIKE LOWER(?) OR LOWER(patients.rut) LIKE LOWER(?) OR LOWER(patients.clinical_record_number) LIKE LOWER(?))');
    params.push(`%${patient}%`, `%${patient}%`, `%${patient}%`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const patients = await all(
    `SELECT patients.*, stages.name AS current_stage_name, roles.name AS responsible_role
     FROM patients
     LEFT JOIN stages ON stages.stage_order = patients.current_stage_order
     LEFT JOIN roles ON roles.id = stages.responsible_role_id
     ${where}
     ORDER BY patients.updated_at DESC, patients.created_at DESC`,
    params
  );

  res.json({ patients });
}));

router.post('/', authenticate, requireRoles('Administrativo', 'Médico'), asyncHandler(async (req, res) => {
  const {
    full_name,
    rut,
    clinical_record_number,
    diagnosis = '',
    admission_date,
    observations = ''
  } = req.body;

  if (!full_name || !rut || !clinical_record_number || !admission_date) {
    return res.status(400).json({ message: 'Nombre, RUT, número de ficha y fecha de ingreso son obligatorios.' });
  }

  const firstStage = await get('SELECT stage_order FROM stages WHERE active = 1 ORDER BY stage_order ASC LIMIT 1');
  if (!firstStage) {
    return res.status(400).json({ message: 'No existen etapas activas configuradas.' });
  }

  const result = await run(
    `INSERT INTO patients
      (full_name, rut, clinical_record_number, diagnosis, admission_date, observations, created_by, current_stage_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [full_name.trim(), rut.trim(), clinical_record_number.trim(), diagnosis.trim(), admission_date, observations.trim(), req.user.id, firstStage.stage_order]
  );

  const stages = await all('SELECT id FROM stages WHERE active = 1 ORDER BY stage_order');
  for (const stage of stages) {
    await run('INSERT INTO patient_stage_reviews (patient_id, stage_id) VALUES (?, ?)', [result.id, stage.id]);
  }

  await createAuditLog({
    user: req.user,
    patientId: result.id,
    action: 'creación',
    comments: 'Ficha digital creada.'
  });

  const created = await get('SELECT * FROM patients WHERE id = ?', [result.id]);
  res.status(201).json({ patient: created });
}));

router.get('/:id', authenticate, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const patient = await get(
    `SELECT patients.*, stages.name AS current_stage_name, roles.name AS responsible_role
     FROM patients
     LEFT JOIN stages ON stages.stage_order = patients.current_stage_order
     LEFT JOIN roles ON roles.id = stages.responsible_role_id
     WHERE patients.id = ?`,
    [id]
  );

  if (!patient) return res.status(404).json({ message: 'Paciente no encontrado.' });

  const rows = await all(
    `SELECT stages.id AS stage_id, stages.stage_order, stages.name AS stage_name,
            stages.description AS stage_description, roles.name AS responsible_role,
            reviews.status AS review_status, reviews.reviewed_at, reviews.observations AS review_observations,
            reviewer.name AS reviewed_by_name,
            requirements.id AS requirement_id, requirements.label, requirements.field_type,
            requirements.required, requirements.options_json, requirements.active AS requirement_active,
            prv.value AS requirement_value
     FROM stages
     INNER JOIN roles ON roles.id = stages.responsible_role_id
     LEFT JOIN patient_stage_reviews AS reviews ON reviews.stage_id = stages.id AND reviews.patient_id = ?
     LEFT JOIN users AS reviewer ON reviewer.id = reviews.reviewed_by
     LEFT JOIN requirements ON requirements.stage_id = stages.id AND requirements.active = 1
     LEFT JOIN patient_requirement_values AS prv ON prv.requirement_id = requirements.id AND prv.patient_id = ?
     WHERE stages.active = 1
     ORDER BY stages.stage_order ASC, requirements.id ASC`,
    [id, id]
  );

  const stageMap = new Map();
  rows.forEach((row) => {
    if (!stageMap.has(row.stage_id)) {
      stageMap.set(row.stage_id, {
        id: row.stage_id,
        stage_order: row.stage_order,
        name: row.stage_name,
        description: row.stage_description,
        responsible_role: row.responsible_role,
        review_status: row.review_status || 'Pendiente',
        reviewed_at: row.reviewed_at,
        reviewed_by_name: row.reviewed_by_name,
        observations: row.review_observations,
        is_current: row.stage_order === patient.current_stage_order,
        can_edit_requirements: canEditRequirements(req.user, patient, {
          stage_order: row.stage_order,
          responsible_role: row.responsible_role
        }),
        can_take_action: canTakeStageAction(req.user, patient, {
          stage_order: row.stage_order,
          responsible_role: row.responsible_role
        }),
        can_act: canTakeStageAction(req.user, patient, {
          stage_order: row.stage_order,
          responsible_role: row.responsible_role
        }),
        requirements: []
      });
    }

    if (row.requirement_id) {
      stageMap.get(row.stage_id).requirements.push({
        id: row.requirement_id,
        label: row.label,
        field_type: row.field_type,
        required: row.required === 1,
        options: parseOptions(row.options_json),
        value: row.requirement_value || ''
      });
    }
  });

  const history = await all(
    `SELECT audit_logs.id, audit_logs.action, audit_logs.comments, audit_logs.created_at,
            users.name AS user_name, audit_logs.user_role, stages.name AS stage_name
     FROM audit_logs
     LEFT JOIN users ON users.id = audit_logs.user_id
     LEFT JOIN stages ON stages.id = audit_logs.stage_id
     WHERE audit_logs.patient_id = ?
     ORDER BY audit_logs.created_at DESC, audit_logs.id DESC`,
    [id]
  );

  res.json({ patient, stages: Array.from(stageMap.values()), history });
}));

router.put('/:id', authenticate, requireRoles('Administrativo', 'Médico'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  const current = await get('SELECT * FROM patients WHERE id = ?', [id]);
  if (!current) return res.status(404).json({ message: 'Paciente no encontrado.' });

  const {
    full_name = current.full_name,
    rut = current.rut,
    clinical_record_number = current.clinical_record_number,
    diagnosis = current.diagnosis,
    admission_date = current.admission_date,
    observations = current.observations
  } = req.body;

  await run(
    `UPDATE patients
     SET full_name = ?, rut = ?, clinical_record_number = ?, diagnosis = ?, admission_date = ?, observations = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [full_name, rut, clinical_record_number, diagnosis, admission_date, observations, id]
  );

  await createAuditLog({ user: req.user, patientId: id, action: 'edición', comments: 'Datos generales de ficha actualizados.' });
  const updated = await get('SELECT * FROM patients WHERE id = ?', [id]);
  res.json({ patient: updated });
}));

router.post('/:id/stages/:stageId/save-requirements', authenticate, asyncHandler(async (req, res) => {
  const { id, stageId } = req.params;
  const { values = {} } = req.body;

  const patient = await get('SELECT * FROM patients WHERE id = ?', [id]);
  if (!patient) return res.status(404).json({ message: 'Paciente no encontrado.' });

  const stage = await getStageWithRole(stageId);
  if (!stage) return res.status(404).json({ message: 'Etapa no encontrada.' });

  if (!canEditRequirements(req.user, patient, stage)) {
    return res.status(400).json({ message: 'Solo se puede modificar la etapa actual o la etapa inmediatamente anterior.' });
  }

  if (!canHandleStage(req.user, stage)) {
    return res.status(403).json({ message: 'Tu rol no puede modificar esta etapa.' });
  }

  const requirements = await all(
    `SELECT requirements.*, prv.value
     FROM requirements
     LEFT JOIN patient_requirement_values AS prv
       ON prv.requirement_id = requirements.id AND prv.patient_id = ?
     WHERE requirements.stage_id = ? AND requirements.active = 1`,
    [id, stageId]
  );
  const allowedIds = new Set(requirements.map((requirement) => String(requirement.id)));
  const nextValues = new Map(requirements.map((requirement) => [String(requirement.id), requirement.value || '']));

  for (const [requirementId, rawValue] of Object.entries(values)) {
    if (!allowedIds.has(String(requirementId))) continue;
    nextValues.set(String(requirementId), normalizeValue(rawValue));
  }

  const review = await get(
    'SELECT status FROM patient_stage_reviews WHERE patient_id = ? AND stage_id = ?',
    [id, stageId]
  );

  if (review?.status === 'Aprobado') {
    const missing = requirements.filter((requirement) => !isRequirementCompleted({
      ...requirement,
      required: requirement.required === 1
    }, nextValues.get(String(requirement.id))));

    if (missing.length > 0) {
      return res.status(400).json({
        message: 'No se puede guardar. Esta etapa ya está aprobada y debe mantener completos sus requisitos obligatorios.',
        missing: missing.map((requirement) => requirement.label)
      });
    }
  }

  for (const [requirementId, rawValue] of Object.entries(values)) {
    if (!allowedIds.has(String(requirementId))) continue;
    await run(
      `INSERT INTO patient_requirement_values (patient_id, stage_id, requirement_id, value, updated_by)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(patient_id, requirement_id)
       DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = CURRENT_TIMESTAMP`,
      [id, stageId, requirementId, normalizeValue(rawValue), req.user.id]
    );
  }

  await run(
    `UPDATE patient_stage_reviews
     SET status = 'En revisión', updated_at = CURRENT_TIMESTAMP
     WHERE patient_id = ? AND stage_id = ? AND status != 'Aprobado'`,
    [id, stageId]
  );

  if (patient.current_stage_order === stage.stage_order) {
    await run(
      `UPDATE patients
       SET current_status = 'En revisión', updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [id]
    );
  } else {
    await run('UPDATE patients SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [id]);
  }

  await createAuditLog({
    user: req.user,
    patientId: id,
    stageId,
    action: 'edición de requisitos',
    comments: `Requisitos actualizados en etapa: ${stage.name}`
  });

  res.json({ message: 'Requisitos guardados correctamente.' });
}));

router.post('/:id/stages/:stageId/action', authenticate, asyncHandler(async (req, res) => {
  const { id, stageId } = req.params;
  const { action, observations = '' } = req.body;

  if (!['approve', 'observe', 'reject'].includes(action)) {
    return res.status(400).json({ message: 'Acción no válida.' });
  }

  const patient = await get('SELECT * FROM patients WHERE id = ?', [id]);
  if (!patient) return res.status(404).json({ message: 'Paciente no encontrado.' });

  const stage = await getStageWithRole(stageId);
  if (!stage) return res.status(404).json({ message: 'Etapa no encontrada.' });

  if (patient.current_status === 'Finalizado') {
    return res.status(400).json({ message: 'La ficha ya está finalizada y no admite nuevas acciones.' });
  }

  if (patient.current_stage_order !== stage.stage_order) {
    return res.status(400).json({ message: 'Solo se puede actuar sobre la etapa actual de la ficha.' });
  }

  if (!canHandleStage(req.user, stage)) {
    return res.status(403).json({ message: 'Tu rol no puede aprobar, observar o rechazar esta etapa.' });
  }

  if ((action === 'observe' || action === 'reject') && !observations.trim()) {
    return res.status(400).json({ message: 'Debes ingresar una observación o motivo.' });
  }

  if (action === 'approve') {
    const requirements = await all(
      `SELECT requirements.*, prv.value
       FROM requirements
       LEFT JOIN patient_requirement_values AS prv
         ON prv.requirement_id = requirements.id AND prv.patient_id = ?
       WHERE requirements.stage_id = ? AND requirements.active = 1`,
      [id, stageId]
    );

    const missing = requirements.filter((requirement) => !isRequirementCompleted({
      ...requirement,
      required: requirement.required === 1
    }, requirement.value));

    if (missing.length > 0) {
      return res.status(400).json({
        message: 'No se puede aprobar. Faltan requisitos obligatorios.',
        missing: missing.map((requirement) => requirement.label)
      });
    }

    await run(
      `UPDATE patient_stage_reviews
       SET status = 'Aprobado', reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP,
           observations = ?, updated_at = CURRENT_TIMESTAMP
       WHERE patient_id = ? AND stage_id = ?`,
      [req.user.id, observations.trim() || null, id, stageId]
    );

    const nextStage = await get(
      `SELECT stage_order, name
       FROM stages
       WHERE active = 1 AND stage_order > ?
       ORDER BY stage_order ASC
       LIMIT 1`,
      [stage.stage_order]
    );

    if (nextStage) {
      await run(
        `UPDATE patients
         SET current_stage_order = ?, current_status = 'Pendiente', updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [nextStage.stage_order, id]
      );
      await createAuditLog({
        user: req.user,
        patientId: id,
        stageId,
        action: 'aprobación',
        comments: observations.trim() || `Etapa aprobada: ${stage.name}`
      });
      await createAuditLog({
        user: req.user,
        patientId: id,
        action: 'avance de etapa',
        comments: `Ficha avanzada a: ${nextStage.name}`
      });
      return res.json({ message: `Etapa aprobada. La ficha avanzó a: ${nextStage.name}` });
    }

    await run(
      `UPDATE patients
       SET current_status = 'Finalizado', updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [id]
    );
    await createAuditLog({
      user: req.user,
      patientId: id,
      stageId,
      action: 'aprobación',
      comments: observations.trim() || `Etapa aprobada: ${stage.name}`
    });
    await createAuditLog({
      user: req.user,
      patientId: id,
      action: 'finalización',
      comments: 'Ficha finalizada.'
    });
    return res.json({ message: 'Etapa aprobada. La ficha quedó finalizada.' });
  }

  const newStatus = action === 'observe' ? 'Observado' : 'Rechazado';
  const auditAction = action === 'observe' ? 'observación' : 'rechazo';

  await run(
    `UPDATE patient_stage_reviews
     SET status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP,
         observations = ?, updated_at = CURRENT_TIMESTAMP
     WHERE patient_id = ? AND stage_id = ?`,
    [newStatus, req.user.id, observations.trim(), id, stageId]
  );

  await run(
    `UPDATE patients
     SET current_status = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [newStatus, id]
  );

  await createAuditLog({
    user: req.user,
    patientId: id,
    stageId,
    action: auditAction,
    comments: observations.trim()
  });

  res.json({ message: `Etapa marcada como ${newStatus.toLowerCase()}.` });
}));

module.exports = router;

