import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import StatusBadge from '../components/StatusBadge.jsx';

const statuses = ['', 'Pendiente', 'En revisión', 'Observado', 'Rechazado', 'Finalizado'];

export default function DashboardPage() {
  const [data, setData] = useState({ summary: {}, patients: [] });
  const [filters, setFilters] = useState({ status: '', patient: '', role: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadDashboard() {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
      const response = await api(`/dashboard?${params.toString()}`);
      setData(response);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  function updateFilter(name, value) {
    setFilters((current) => ({ ...current, [name]: value }));
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Panel de control</h1>
          <p>Vista rápida del estado de las fichas digitales.</p>
        </div>
        <Link className="button primary" to="/pacientes">Nueva ficha</Link>
      </header>

      <section className="stats-grid">
        <Stat title="Total" value={data.summary.total || 0} />
        <Stat title="Pendientes" value={data.summary.pending || 0} />
        <Stat title="En revisión" value={data.summary.inReview || 0} />
        <Stat title="Observadas" value={data.summary.observed || 0} />
        <Stat title="Rechazadas" value={data.summary.rejected || 0} />
        <Stat title="Finalizadas" value={data.summary.finalized || 0} />
        <Stat title="Etapas aprobadas" value={data.summary.approvedStages || 0} />
      </section>

      <section className="card">
        <div className="card-title-row">
          <h2>Fichas digitales</h2>
          <button className="button secondary" onClick={loadDashboard}>Aplicar filtros</button>
        </div>

        <div className="filters">
          <label>
            Estado
            <select value={filters.status} onChange={(event) => updateFilter('status', event.target.value)}>
              {statuses.map((status) => <option key={status} value={status}>{status || 'Todos'}</option>)}
            </select>
          </label>
          <label>
            Paciente / RUT / ficha
            <input value={filters.patient} onChange={(event) => updateFilter('patient', event.target.value)} placeholder="Buscar..." />
          </label>
          <label>
            Rol responsable
            <select value={filters.role} onChange={(event) => updateFilter('role', event.target.value)}>
              <option value="">Todos</option>
              <option>Médico</option>
              <option>Físico médico</option>
              <option>Tecnólogo médico</option>
              <option>Enfermería</option>
              <option>Administrativo</option>
            </select>
          </label>
        </div>

        {error && <div className="alert error">{error}</div>}
        {loading ? <p>Cargando...</p> : <PatientTable patients={data.patients} />}
      </section>
    </div>
  );
}

function Stat({ title, value }) {
  return (
    <div className="stat-card">
      <span>{title}</span>
      <strong>{value}</strong>
    </div>
  );
}

function PatientTable({ patients }) {
  if (!patients.length) return <p className="empty">No hay fichas con esos filtros.</p>;

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Paciente</th>
            <th>RUT</th>
            <th>Ficha</th>
            <th>Estado</th>
            <th>Etapa actual</th>
            <th>Responsable</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {patients.map((patient) => (
            <tr key={patient.id}>
              <td>{patient.full_name}</td>
              <td>{patient.rut}</td>
              <td>{patient.clinical_record_number}</td>
              <td><StatusBadge status={patient.current_status} /></td>
              <td>{patient.current_stage_name || 'Sin etapa'}</td>
              <td>{patient.responsible_role || '-'}</td>
              <td><Link to={`/pacientes/${patient.id}`}>Ver ficha</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
