import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../services/api.js';
import StatusBadge from '../components/StatusBadge.jsx';
import StageTimeline from '../components/StageTimeline.jsx';

export default function PatientDetailPage() {
  const { id } = useParams();
  const [data, setData] = useState({ patient: null, stages: [], history: [] });
  const [values, setValues] = useState({});
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedStageId, setSelectedStageId] = useState(null);

  async function loadPatient() {
    setLoading(true);
    setError('');
    try {
      const response = await api(`/patients/${id}`);
      setData(response);
      const nextValues = {};
      response.stages.forEach((stage) => {
        stage.requirements.forEach((requirement) => {
          nextValues[requirement.id] = requirement.value || '';
        });
      });
      setValues(nextValues);
      setSelectedStageId((current) => {
        if (current && response.stages.some((stage) => stage.id === current)) return current;
        return response.stages.find((stage) => stage.is_current)?.id || response.stages[0]?.id || null;
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPatient();
  }, [id]);

  const currentStage = useMemo(() => data.stages.find((stage) => stage.is_current), [data.stages]);
  const selectedStage = useMemo(
    () => data.stages.find((stage) => stage.id === selectedStageId) || currentStage,
    [data.stages, selectedStageId, currentStage]
  );

  function updateRequirement(requirementId, value) {
    setValues((current) => ({ ...current, [requirementId]: value }));
  }

  async function saveRequirements() {
    if (!selectedStage) return;
    setError('');
    setMessage('');
    try {
      await api(`/patients/${id}/stages/${selectedStage.id}/save-requirements`, {
        method: 'POST',
        body: { values }
      });
      setMessage('Requisitos guardados correctamente.');
      await loadPatient();
    } catch (err) {
      if (err.details?.missing?.length) {
        setError(`${err.message}: ${err.details.missing.join(', ')}`);
      } else {
        setError(err.message);
      }
    }
  }

  async function stageAction(action) {
    if (!currentStage) return;
    setError('');
    setMessage('');
    try {
      if (action === 'approve') {
        await api(`/patients/${id}/stages/${currentStage.id}/save-requirements`, {
          method: 'POST',
          body: { values }
        });
      }

      const response = await api(`/patients/${id}/stages/${currentStage.id}/action`, {
        method: 'POST',
        body: { action, observations: comment }
      });
      setMessage(response.message);
      setComment('');
      await loadPatient();
    } catch (err) {
      if (err.details?.missing?.length) {
        setError(`${err.message}: ${err.details.missing.join(', ')}`);
      } else {
        setError(err.message);
      }
    }
  }

  if (loading) return <div className="page"><p>Cargando ficha...</p></div>;
  if (error && !data.patient) return <div className="page"><div className="alert error">{error}</div></div>;

  return (
    <div className="page patient-detail">
      <header className="page-header">
        <div>
          <Link to="/pacientes" className="back-link">← Volver a pacientes</Link>
          <h1>{data.patient.full_name}</h1>
          <p>{data.patient.rut} · Ficha {data.patient.clinical_record_number}</p>
        </div>
        <StatusBadge status={data.patient.current_status} />
      </header>

      <section className="card summary-card">
        <div><span>Diagnóstico</span><strong>{data.patient.diagnosis || 'No registrado'}</strong></div>
        <div><span>Ingreso</span><strong>{data.patient.admission_date}</strong></div>
        <div><span>Etapa actual</span><strong>{data.patient.current_stage_name || 'Sin etapa'}</strong></div>
        <div><span>Responsable actual</span><strong>{data.patient.responsible_role || '-'}</strong></div>
      </section>

      <div className="detail-grid">
        <section className="card">
          <h2>Flujo por etapas</h2>
          <StageTimeline stages={data.stages} selectedStageId={selectedStage?.id} onSelectStage={setSelectedStageId} />
        </section>

        <section className="card">
          <h2>{selectedStage?.is_current ? 'Etapa actual' : 'Etapa seleccionada'}</h2>
          {!selectedStage ? (
            <p className="empty">La ficha no tiene etapas configuradas.</p>
          ) : (
            <>
              <div className="stage-head">
                <div>
                  <h3>{selectedStage.name}</h3>
                  <p>{selectedStage.description}</p>
                </div>
                <StatusBadge status={selectedStage.review_status} />
              </div>
              <p className="hint">Rol responsable: {selectedStage.responsible_role}</p>

              <div className="requirements">
                {selectedStage.requirements.map((requirement) => (
                  <RequirementField
                    key={requirement.id}
                    requirement={requirement}
                    value={values[requirement.id]}
                    disabled={!selectedStage.can_edit_requirements}
                    onChange={(value) => updateRequirement(requirement.id, value)}
                  />
                ))}
              </div>

              {data.patient.current_status === 'Finalizado' && <div className="alert warning">Ficha finalizada: las etapas quedan disponibles solo para consulta.</div>}
              {data.patient.current_status !== 'Finalizado' && !selectedStage.can_edit_requirements && <div className="alert warning">Tu rol puede ver esta etapa, pero no modificarla.</div>}
              {selectedStage.can_edit_requirements && !selectedStage.is_current && (
                <div className="alert warning">Puedes corregir esta etapa porque es la inmediatamente anterior. Si la ficha avanza otra etapa, quedará bloqueada.</div>
              )}

              {selectedStage.is_current && (
                <label>
                  Observación para aprobar, observar o rechazar
                  <textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Escribe una observación o motivo cuando corresponda." disabled={!selectedStage.can_take_action} />
                </label>
              )}

              {error && <div className="alert error">{error}</div>}
              {message && <div className="alert success">{message}</div>}

              <div className="actions-row">
                <button className="button secondary" onClick={saveRequirements} disabled={!selectedStage.can_edit_requirements}>Guardar requisitos</button>
                {selectedStage.is_current && (
                  <>
                    <button className="button success" onClick={() => stageAction('approve')} disabled={!selectedStage.can_take_action}>Aprobar</button>
                    <button className="button warning" onClick={() => stageAction('observe')} disabled={!selectedStage.can_take_action}>Observar</button>
                    <button className="button danger" onClick={() => stageAction('reject')} disabled={!selectedStage.can_take_action}>Rechazar</button>
                  </>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      <section className="card">
        <h2>Historial y trazabilidad</h2>
        {!data.history.length ? <p className="empty">Sin acciones registradas.</p> : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Usuario</th>
                  <th>Rol</th>
                  <th>Etapa</th>
                  <th>Acción</th>
                  <th>Comentarios</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((item) => (
                  <tr key={item.id}>
                    <td>{new Date(item.created_at).toLocaleString()}</td>
                    <td>{item.user_name || 'Sistema'}</td>
                    <td>{item.user_role || '-'}</td>
                    <td>{item.stage_name || '-'}</td>
                    <td>{item.action}</td>
                    <td>{item.comments || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function RequirementField({ requirement, value, disabled, onChange }) {
  const label = `${requirement.label}${requirement.required ? ' *' : ''}`;

  if (requirement.field_type === 'checkbox') {
    return (
      <label className="checkbox-line">
        <input
          type="checkbox"
          checked={value === true || value === 'true' || value === '1'}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        {label}
      </label>
    );
  }

  if (requirement.field_type === 'select') {
    return (
      <label>
        {label}
        <select value={value || ''} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
          <option value="">Seleccionar...</option>
          {requirement.options.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
    );
  }

  if (requirement.field_type === 'textarea') {
    return (
      <label>
        {label}
        <textarea value={value || ''} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
      </label>
    );
  }

  return (
    <label>
      {label}
      <input value={value || ''} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
