import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api.js';
import StatusBadge from '../components/StatusBadge.jsx';

const initialForm = {
  full_name: '',
  rut: '',
  clinical_record_number: '',
  diagnosis: '',
  admission_date: new Date().toISOString().slice(0, 10),
  observations: ''
};

export default function PatientsPage() {
  const [patients, setPatients] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const navigate = useNavigate();

  async function loadPatients() {
    try {
      const response = await api('/patients');
      setPatients(response.patients);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadPatients();
  }, []);

  function updateField(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function createPatient(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      const response = await api('/patients', { method: 'POST', body: form });
      setMessage('Ficha creada correctamente.');
      setForm(initialForm);
      await loadPatients();
      navigate(`/pacientes/${response.patient.id}`);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="page two-columns">
      <section>
        <header className="page-header compact">
          <div>
            <h1>Fichas digitales</h1>
            <p>Crear y consultar fichas digitales.</p>
          </div>
        </header>

        <div className="card">
          <h2>Nueva ficha digital</h2>
          <form className="form-grid" onSubmit={createPatient}>
            <label>Nombre completo<input value={form.full_name} onChange={(e) => updateField('full_name', e.target.value)} required /></label>
            <label>RUT o identificador<input value={form.rut} onChange={(e) => updateField('rut', e.target.value)} required /></label>
            <label>Número de ficha clínica<input value={form.clinical_record_number} onChange={(e) => updateField('clinical_record_number', e.target.value)} required /></label>
            <label>Fecha de ingreso<input type="date" value={form.admission_date} onChange={(e) => updateField('admission_date', e.target.value)} required /></label>
            <label className="span-2">Diagnóstico o motivo clínico<textarea value={form.diagnosis} onChange={(e) => updateField('diagnosis', e.target.value)} /></label>
            <label className="span-2">Observaciones generales<textarea value={form.observations} onChange={(e) => updateField('observations', e.target.value)} /></label>
            {error && <div className="alert error span-2">{error}</div>}
            {message && <div className="alert success span-2">{message}</div>}
            <button className="button primary span-2">Crear ficha</button>
          </form>
        </div>
      </section>

      <section className="card">
        <h2>Fichas existentes</h2>
        {!patients.length ? <p className="empty">Aún no hay pacientes.</p> : (
          <div className="patient-list">
            {patients.map((patient) => (
              <Link to={`/pacientes/${patient.id}`} className="patient-card" key={patient.id}>
                <div>
                  <strong>{patient.full_name}</strong>
                  <span>{patient.rut} · {patient.clinical_record_number}</span>
                </div>
                <StatusBadge status={patient.current_status} />
                <small>{patient.current_stage_name}</small>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
