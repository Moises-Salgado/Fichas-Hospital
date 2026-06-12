require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { connectDatabase, initializeDatabase } = require('./db');
const { notFound, errorHandler } = require('./middleware/errors');

const authRoutes = require('./routes/auth.routes');
const rolesRoutes = require('./routes/roles.routes');
const usersRoutes = require('./routes/users.routes');
const patientsRoutes = require('./routes/patients.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const stagesRoutes = require('./routes/stages.routes');

const app = express();
const port = process.env.PORT || 4000;

app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 500 }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'radioterapia-flujo-digital-backend' });
});

app.use('/api/auth', authRoutes);
app.use('/api/roles', rolesRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/patients', patientsRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/stages', stagesRoutes);

app.use(notFound);
app.use(errorHandler);

async function start() {
  connectDatabase();
  await initializeDatabase();
  app.listen(port, () => {
    console.log(`Backend listo en http://localhost:${port}/api`);
  });
}

start().catch((error) => {
  console.error('No se pudo iniciar el backend:', error);
  process.exit(1);
});
