const { run } = require('../db');

async function createAuditLog({ user, patientId = null, stageId = null, action, comments = null }) {
  await run(
    `INSERT INTO audit_logs (user_id, user_role, patient_id, stage_id, action, comments)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [user?.id || null, user?.role_name || null, patientId, stageId, action, comments]
  );
}

module.exports = { createAuditLog };
