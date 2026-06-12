const express = require('express');
const { all, get } = require('../db');
const { authenticate } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errors');

const router = express.Router();

router.get('/', authenticate, asyncHandler(async (req, res) => {
  const { status, stage, patient, role, from, to } = req.query;
  const conditions = [];
  const params = [];

  if (status) {
    conditions.push('patients.current_status = ?');
    params.push(status);
  }
  if (stage) {
    conditions.push('patients.current_stage_order = ?');
    params.push(Number(stage));
  }
  if (patient) {
    conditions.push('(LOWER(patients.full_name) LIKE LOWER(?) OR LOWER(patients.rut) LIKE LOWER(?) OR LOWER(patients.clinical_record_number) LIKE LOWER(?))');
    params.push(`%${patient}%`, `%${patient}%`, `%${patient}%`);
  }
  if (role) {
    conditions.push('current_role.name = ?');
    params.push(role);
  }
  if (from) {
    conditions.push('patients.admission_date >= ?');
    params.push(from);
  }
  if (to) {
    conditions.push('patients.admission_date <= ?');
    params.push(to);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const patients = await all(
    `SELECT patients.id, patients.full_name, patients.rut, patients.clinical_record_number,
            patients.diagnosis, patients.admission_date, patients.current_status,
            patients.current_stage_order, current_stage.name AS current_stage_name,
            current_role.name AS responsible_role
     FROM patients
     LEFT JOIN stages AS current_stage ON current_stage.stage_order = patients.current_stage_order
     LEFT JOIN roles AS current_role ON current_role.id = current_stage.responsible_role_id
     ${where}
     ORDER BY patients.updated_at DESC, patients.created_at DESC`,
    params
  );

  const summary = await get(
    `SELECT
      SUM(CASE WHEN current_status = 'Pendiente' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN current_status = 'En revisión' THEN 1 ELSE 0 END) AS inReview,
      SUM(CASE WHEN current_status = 'Observado' THEN 1 ELSE 0 END) AS observed,
      SUM(CASE WHEN current_status = 'Rechazado' THEN 1 ELSE 0 END) AS rejected,
      SUM(CASE WHEN current_status = 'Finalizado' THEN 1 ELSE 0 END) AS finalized,
      COUNT(*) AS total
     FROM patients`
  );

  const approvedStages = await get(
    `SELECT COUNT(*) AS count
     FROM patient_stage_reviews
     WHERE status = 'Aprobado'`
  );

  res.json({
    summary: {
      pending: summary.pending || 0,
      inReview: summary.inReview || 0,
      observed: summary.observed || 0,
      rejected: summary.rejected || 0,
      finalized: summary.finalized || 0,
      total: summary.total || 0,
      approvedStages: approvedStages.count || 0
    },
    patients
  });
}));

module.exports = router;
