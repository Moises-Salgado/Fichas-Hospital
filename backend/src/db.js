const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');

let db;

function resolveDbPath() {
  const configured = process.env.DB_PATH || './data/radioterapia.sqlite';
  return path.isAbsolute(configured)
    ? configured
    : path.join(__dirname, '..', configured);
}

function connectDatabase() {
  const dbPath = resolveDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  db = new sqlite3.Database(dbPath);
  db.run('PRAGMA foreign_keys = ON');
  return db;
}

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) return reject(err);
      resolve({ id: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

async function initializeDatabase() {
  await run(`
    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role_id INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (role_id) REFERENCES roles(id)
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS stages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stage_order INTEGER NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT,
      responsible_role_id INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (responsible_role_id) REFERENCES roles(id)
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS requirements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stage_id INTEGER NOT NULL,
      label TEXT NOT NULL,
      field_type TEXT NOT NULL CHECK(field_type IN ('checkbox', 'text', 'textarea', 'select')),
      required INTEGER NOT NULL DEFAULT 1,
      options_json TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (stage_id) REFERENCES stages(id) ON DELETE CASCADE
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      rut TEXT NOT NULL,
      clinical_record_number TEXT NOT NULL,
      diagnosis TEXT,
      admission_date TEXT NOT NULL,
      current_status TEXT NOT NULL DEFAULT 'Pendiente',
      current_stage_order INTEGER NOT NULL DEFAULT 1,
      observations TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id)
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS patient_stage_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      stage_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pendiente',
      reviewed_by INTEGER,
      reviewed_at TEXT,
      observations TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(patient_id, stage_id),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (stage_id) REFERENCES stages(id) ON DELETE CASCADE,
      FOREIGN KEY (reviewed_by) REFERENCES users(id)
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS patient_requirement_values (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      stage_id INTEGER NOT NULL,
      requirement_id INTEGER NOT NULL,
      value TEXT,
      updated_by INTEGER,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(patient_id, requirement_id),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (stage_id) REFERENCES stages(id) ON DELETE CASCADE,
      FOREIGN KEY (requirement_id) REFERENCES requirements(id) ON DELETE CASCADE,
      FOREIGN KEY (updated_by) REFERENCES users(id)
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      user_role TEXT,
      patient_id INTEGER,
      stage_id INTEGER,
      action TEXT NOT NULL,
      comments TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
      FOREIGN KEY (stage_id) REFERENCES stages(id) ON DELETE SET NULL
    )
  `);

  await seedInitialData();
  await normalizeStoredText();
}

function normalizeText(value) {
  if (typeof value !== 'string') return value;

  const replacements = {
    'Ã¡': 'á',
    'Ã©': 'é',
    'Ã­': 'í',
    'Ã³': 'ó',
    'Ãº': 'ú',
    'Ã±': 'ñ',
    'Ã': 'Á',
    'Ã‰': 'É',
    'Ã': 'Í',
    'Ã“': 'Ó',
    'Ãš': 'Ú',
    'Ã‘': 'Ñ',
    'Â·': '·',
    'â†': '←'
  };

  return Object.entries(replacements).reduce(
    (text, [from, to]) => text.split(from).join(to),
    value
  );
}

async function normalizeTableColumns(table, columns) {
  const rows = await all(`SELECT id, ${columns.join(', ')} FROM ${table}`);

  for (const row of rows) {
    const changedColumns = columns.filter((column) => normalizeText(row[column]) !== row[column]);
    if (changedColumns.length === 0) continue;

    const assignments = changedColumns.map((column) => `${column} = ?`).join(', ');
    const values = changedColumns.map((column) => normalizeText(row[column]));
    await run(`UPDATE ${table} SET ${assignments} WHERE id = ?`, [...values, row.id]);
  }
}

async function normalizeStoredText() {
  await normalizeTableColumns('roles', ['name', 'description']);
  await normalizeTableColumns('users', ['name']);
  await normalizeTableColumns('stages', ['name', 'description']);
  await normalizeTableColumns('requirements', ['label', 'options_json']);
  await normalizeTableColumns('patients', ['full_name', 'diagnosis', 'current_status', 'observations']);
  await normalizeTableColumns('patient_stage_reviews', ['status', 'observations']);
  await normalizeTableColumns('patient_requirement_values', ['value']);
  await normalizeTableColumns('audit_logs', ['user_role', 'action', 'comments']);
}

async function seedInitialData() {
  const roleCount = await get('SELECT COUNT(*) AS count FROM roles');
  if (!roleCount || roleCount.count === 0) {
    const roles = [
      ['Administrador', 'Administra usuarios, roles, etapas y configuración general.'],
      ['Médico', 'Revisa y aprueba etapas médicas.'],
      ['Físico médico', 'Revisa planificación, dosimetría y QA físico.'],
      ['Tecnólogo médico', 'Gestiona etapas operativas, simulación y tratamiento.'],
      ['Enfermería', 'Registra y revisa controles clínicos de enfermería.'],
      ['Administrativo', 'Registra ingresos administrativos y datos básicos.']
    ];
    for (const role of roles) {
      await run('INSERT INTO roles (name, description) VALUES (?, ?)', role);
    }
  }

  const roles = await all('SELECT id, name FROM roles');
  const roleByName = Object.fromEntries(roles.map((role) => [role.name, role.id]));

  const userCount = await get('SELECT COUNT(*) AS count FROM users');
  if (!userCount || userCount.count === 0) {
    const users = [
      ['Administrador Demo', 'admin', 'admin@hospital.local', 'Admin123!', 'Administrador'],
      ['Médico Demo', 'medico', 'medico@hospital.local', 'Medico123!', 'Médico'],
      ['Físico Médico Demo', 'fisico', 'fisico@hospital.local', 'Fisico123!', 'Físico médico'],
      ['Tecnólogo Médico Demo', 'tecnologo', 'tec@hospital.local', 'Tecno123!', 'Tecnólogo médico'],
      ['Enfermería Demo', 'enfermeria', 'enfermeria@hospital.local', 'Enfermeria123!', 'Enfermería'],
      ['Administrativo Demo', 'administrativo', 'administrativo@hospital.local', 'Administ123!', 'Administrativo']
    ];

    for (const [name, username, email, password, roleName] of users) {
      const passwordHash = await bcrypt.hash(password, 10);
      await run(
        'INSERT INTO users (name, username, email, password_hash, role_id) VALUES (?, ?, ?, ?, ?)',
        [name, username, email, passwordHash, roleByName[roleName]]
      );
    }
  }

  const stageCount = await get('SELECT COUNT(*) AS count FROM stages');
  if (!stageCount || stageCount.count === 0) {
    const stages = [
      [1, 'Ingreso administrativo del paciente', 'Registro inicial y validación de datos administrativos.', 'Administrativo', [
        ['Datos personales verificados', 'checkbox', 1, null],
        ['Número de ficha clínica registrado', 'checkbox', 1, null],
        ['Documentación administrativa revisada', 'checkbox', 1, null],
        ['Observaciones administrativas', 'textarea', 0, null]
      ]],
      [2, 'Evaluación médica inicial', 'Confirmación clínica inicial e indicación de tratamiento.', 'Médico', [
        ['Diagnóstico confirmado', 'checkbox', 1, null],
        ['Indicación médica registrada', 'checkbox', 1, null],
        ['Consentimiento informado revisado', 'checkbox', 1, null],
        ['Observaciones clínicas completadas', 'textarea', 1, null]
      ]],
      [3, 'Simulación', 'Preparación técnica e imágenes de simulación.', 'Tecnólogo médico', [
        ['Paciente citado y preparado', 'checkbox', 1, null],
        ['Posicionamiento definido', 'checkbox', 1, null],
        ['Imágenes de simulación disponibles', 'checkbox', 1, null],
        ['Sistema de inmovilización registrado', 'text', 0, null]
      ]],
      [4, 'Contorneo', 'Delineación de volúmenes y órganos de riesgo.', 'Médico', [
        ['Volumen blanco definido', 'checkbox', 1, null],
        ['Órganos de riesgo delineados', 'checkbox', 1, null],
        ['Contorneo revisado', 'checkbox', 1, null],
        ['Comentario de contorneo', 'textarea', 0, null]
      ]],
      [5, 'Planificación dosimétrica', 'Diseño y cálculo del plan dosimétrico.', 'Físico médico', [
        ['Técnica de tratamiento', 'select', 1, ['3D', 'IMRT', 'VMAT', 'SBRT', 'Otra']],
        ['Restricciones dosimétricas verificadas', 'checkbox', 1, null],
        ['Cálculo de dosis completado', 'checkbox', 1, null],
        ['Observaciones de planificación', 'textarea', 0, null]
      ]],
      [6, 'Revisión física médica', 'Revisión independiente y seguridad física del plan.', 'Físico médico', [
        ['Unidades monitor revisadas', 'checkbox', 1, null],
        ['Dosis y fraccionamiento revisados', 'checkbox', 1, null],
        ['QA físico definido o realizado', 'checkbox', 1, null],
        ['Resultado revisión física', 'textarea', 0, null]
      ]],
      [7, 'Aprobación médica del plan', 'Validación final del plan por médico responsable.', 'Médico', [
        ['Plan dosimétrico revisado por médico', 'checkbox', 1, null],
        ['Prescripción coincide con plan', 'checkbox', 1, null],
        ['Aprobación médica final registrada', 'checkbox', 1, null],
        ['Comentario de aprobación médica', 'textarea', 0, null]
      ]],
      [8, 'Inicio de tratamiento', 'Inicio operativo del tratamiento en equipo.', 'Tecnólogo médico', [
        ['Identificación del paciente verificada', 'checkbox', 1, null],
        ['Plan cargado correctamente en sistema', 'checkbox', 1, null],
        ['Primera fracción registrada', 'checkbox', 1, null],
        ['Observaciones de inicio', 'textarea', 0, null]
      ]],
      [9, 'Finalización del proceso', 'Cierre del flujo y registro de término.', 'Enfermería', [
        ['Tratamiento finalizado o cierre clínico registrado', 'checkbox', 1, null],
        ['Indicaciones posteriores registradas', 'checkbox', 1, null],
        ['Seguimiento o control indicado', 'checkbox', 1, null],
        ['Observaciones finales', 'textarea', 0, null]
      ]]
    ];

    for (const [order, name, description, roleName, requirements] of stages) {
      const result = await run(
        'INSERT INTO stages (stage_order, name, description, responsible_role_id) VALUES (?, ?, ?, ?)',
        [order, name, description, roleByName[roleName]]
      );

      for (const [label, fieldType, required, options] of requirements) {
        await run(
          'INSERT INTO requirements (stage_id, label, field_type, required, options_json) VALUES (?, ?, ?, ?, ?)',
          [result.id, label, fieldType, required, options ? JSON.stringify(options) : null]
        );
      }
    }
  }

  const patientCount = await get('SELECT COUNT(*) AS count FROM patients');
  if (!patientCount || patientCount.count === 0) {
    const admin = await get("SELECT id FROM users WHERE email = 'admin@hospital.local'");
    const patientResult = await run(
      `INSERT INTO patients
        (full_name, rut, clinical_record_number, diagnosis, admission_date, observations, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ['Paciente Demo', '11.111.111-1', 'FC-DEMO-001', 'Caso demo para validar flujo', new Date().toISOString().slice(0, 10), 'Paciente ficticio para pruebas del MVP.', admin.id]
    );
    const stages = await all('SELECT id FROM stages WHERE active = 1 ORDER BY stage_order');
    for (const stage of stages) {
      await run('INSERT INTO patient_stage_reviews (patient_id, stage_id) VALUES (?, ?)', [patientResult.id, stage.id]);
    }
    await run(
      `INSERT INTO audit_logs (user_id, user_role, patient_id, action, comments)
       VALUES (?, ?, ?, ?, ?)`,
      [admin.id, 'Administrador', patientResult.id, 'creación', 'Creación automática de paciente demo.']
    );
  }
}

module.exports = {
  connectDatabase,
  initializeDatabase,
  run,
  get,
  all
};
