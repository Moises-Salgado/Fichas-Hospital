import { useEffect, useState } from 'react';
import { api } from '../services/api.js';

export default function AdminPanelPage() {
  const [stages, setStages] = useState([]);
  const [roles, setRoles] = useState([]);
  const [stageForm, setStageForm] = useState({ name: '', description: '', responsible_role_id: '' });
  const [requirementForm, setRequirementForm] = useState({ stage_id: '', label: '', field_type: 'checkbox', required: true, options: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    try {
      const [stagesResponse, rolesResponse] = await Promise.all([api('/stages'), api('/roles')]);
      setStages(stagesResponse.stages);
      setRoles(rolesResponse.roles.filter((role) => role.name !== 'Administrador'));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function createStage(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      await api('/stages', {
        method: 'POST',
        body: {
          name: stageForm.name,
          description: stageForm.description,
          responsible_role_id: Number(stageForm.responsible_role_id)
        }
      });
      setMessage('Etapa creada correctamente.');
      setStageForm({ name: '', description: '', responsible_role_id: '' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function createRequirement(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      const options = requirementForm.options
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

      await api(`/stages/${requirementForm.stage_id}/requirements`, {
        method: 'POST',
        body: {
          label: requirementForm.label,
          field_type: requirementForm.field_type,
          required: requirementForm.required,
          options
        }
      });
      setMessage('Requisito creado correctamente.');
      setRequirementForm({ stage_id: '', label: '', field_type: 'checkbox', required: true, options: '' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  function fieldTypeLabel(type) {
    const labels = {
      checkbox: 'Casilla',
      text: 'Texto corto',
      textarea: 'Texto largo',
      select: 'Lista desplegable'
    };
    return labels[type] || type;
  }

  return (
    <div className="page admin-page">
      <header className="page-header">
        <div>
          <h1>Administración del flujo</h1>
          <p>Configura el flujo inicial, roles responsables y requisitos por etapa.</p>
        </div>
      </header>

      {error && <div className="alert error">{error}</div>}
      {message && <div className="alert success">{message}</div>}

      <div className="two-columns">
        <section className="card">
          <h2>Nueva etapa</h2>
          <form className="form-grid" onSubmit={createStage}>
            <label className="span-2">Nombre de etapa<input value={stageForm.name} onChange={(e) => setStageForm({ ...stageForm, name: e.target.value })} required /></label>
            <label className="span-2">Descripción<textarea value={stageForm.description} onChange={(e) => setStageForm({ ...stageForm, description: e.target.value })} /></label>
            <label className="span-2">Rol responsable
              <select value={stageForm.responsible_role_id} onChange={(e) => setStageForm({ ...stageForm, responsible_role_id: e.target.value })} required>
                <option value="">Seleccionar...</option>
                {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
              </select>
            </label>
            <button className="button primary span-2">Agregar etapa al final</button>
          </form>
        </section>

        <section className="card">
          <h2>Nuevo requisito</h2>
          <form className="form-grid" onSubmit={createRequirement}>
            <label className="span-2">Etapa
              <select value={requirementForm.stage_id} onChange={(e) => setRequirementForm({ ...requirementForm, stage_id: e.target.value })} required>
                <option value="">Seleccionar...</option>
                {stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.stage_order}. {stage.name}</option>)}
              </select>
            </label>
            <label className="span-2">Nombre del requisito<input value={requirementForm.label} onChange={(e) => setRequirementForm({ ...requirementForm, label: e.target.value })} required /></label>
            <label>Tipo
              <select value={requirementForm.field_type} onChange={(e) => setRequirementForm({ ...requirementForm, field_type: e.target.value })}>
                <option value="checkbox">Checkbox</option>
                <option value="text">Texto</option>
                <option value="textarea">Texto largo</option>
                <option value="select">Lista desplegable</option>
              </select>
            </label>
            <label className="checkbox-line admin-check">
              <input type="checkbox" checked={requirementForm.required} onChange={(e) => setRequirementForm({ ...requirementForm, required: e.target.checked })} />
              Obligatorio
            </label>
            {requirementForm.field_type === 'select' && (
              <label className="span-2">Opciones separadas por coma<input value={requirementForm.options} onChange={(e) => setRequirementForm({ ...requirementForm, options: e.target.value })} placeholder="3D, IMRT, VMAT" /></label>
            )}
            <button className="button primary span-2">Agregar requisito</button>
          </form>
        </section>
      </div>

      <section className="card">
        <h2>Flujo configurado</h2>
        <div className="stage-admin-list">
          {stages.map((stage) => (
            <article key={stage.id} className="stage-admin-card">
              <div>
                <strong>{stage.stage_order}. {stage.name}</strong>
                <span>{stage.description}</span>
                <small>Responsable: {stage.responsible_role}</small>
              </div>
              <ul>
                {stage.requirements.map((requirement) => (
                  <li key={requirement.id}>{requirement.label} · {fieldTypeLabel(requirement.field_type)}{requirement.required ? ' · obligatorio' : ''}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
