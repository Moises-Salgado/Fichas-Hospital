import { useEffect, useState } from 'react';
import { api } from '../services/api.js';

const emptyForm = {
  name: '',
  username: '',
  email: '',
  password: '',
  role_id: '',
  active: true
};

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingUserId, setEditingUserId] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const isEditing = Boolean(editingUserId);

  async function load() {
    try {
      const [usersResponse, rolesResponse] = await Promise.all([api('/users'), api('/roles')]);
      setUsers(usersResponse.users);
      setRoles(rolesResponse.roles);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function update(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  function resetForm() {
    setForm(emptyForm);
    setEditingUserId(null);
    setError('');
    setMessage('');
  }

  function editUser(user) {
    setEditingUserId(user.id);
    setForm({
      name: user.name,
      username: user.username,
      email: user.email,
      password: '',
      role_id: String(user.role_id),
      active: user.active === 1 || user.active === true
    });
    setError('');
    setMessage('');
  }

  async function saveUser(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    const payload = {
      ...form,
      role_id: Number(form.role_id)
    };

    if (isEditing && !payload.password) {
      delete payload.password;
    }

    try {
      if (isEditing) {
        await api(`/users/${editingUserId}`, { method: 'PUT', body: payload });
        setMessage('Usuario actualizado correctamente.');
      } else {
        await api('/users', { method: 'POST', body: payload });
        setMessage('Usuario creado correctamente.');
      }

      setForm(emptyForm);
      setEditingUserId(null);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteUser(user) {
    const confirmed = window.confirm(`¿Eliminar el usuario ${user.name}? Esta acción no se puede deshacer.`);
    if (!confirmed) return;

    setError('');
    setMessage('');
    try {
      const response = await api(`/users/${user.id}`, { method: 'DELETE' });
      setMessage(response.message);
      if (editingUserId === user.id) {
        setForm(emptyForm);
        setEditingUserId(null);
      }
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="page two-columns">
      <section className="card">
        <h1>Gestión de usuarios</h1>
        <p className="hint">Crea, edita, desactiva o elimina cuentas del sistema.</p>
        <form className="form-grid" onSubmit={saveUser}>
          <label>Nombre<input value={form.name} onChange={(e) => update('name', e.target.value)} required /></label>
          <label>Usuario<input value={form.username} onChange={(e) => update('username', e.target.value)} required /></label>
          <label>Correo<input type="email" value={form.email} onChange={(e) => update('email', e.target.value)} required /></label>
          <label>
            Contraseña
            <input
              type="password"
              value={form.password}
              onChange={(e) => update('password', e.target.value)}
              required={!isEditing}
              minLength={form.password || !isEditing ? 8 : undefined}
              placeholder={isEditing ? 'Dejar en blanco para mantenerla' : ''}
            />
          </label>
          <label>Rol
            <select value={form.role_id} onChange={(e) => update('role_id', e.target.value)} required>
              <option value="">Seleccionar rol...</option>
              {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
            </select>
          </label>
          <label className="checkbox-line admin-check">
            <input type="checkbox" checked={form.active} onChange={(e) => update('active', e.target.checked)} />
            Usuario activo
          </label>
          {error && <div className="alert error span-2">{error}</div>}
          {message && <div className="alert success span-2">{message}</div>}
          <div className="actions-row span-2">
            <button className="button primary">{isEditing ? 'Guardar cambios' : 'Crear usuario'}</button>
            {isEditing && <button type="button" className="button secondary" onClick={resetForm}>Cancelar edición</button>}
          </div>
        </form>
      </section>

      <section className="card">
        <h2>Usuarios registrados</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Usuario</th>
                <th>Correo</th>
                <th>Rol</th>
                <th>Activo</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.name}</td>
                  <td>{user.username}</td>
                  <td>{user.email}</td>
                  <td>{user.role_name}</td>
                  <td>{user.active ? 'Sí' : 'No'}</td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="button secondary compact" onClick={() => editUser(user)}>Editar</button>
                      <button type="button" className="button danger compact" onClick={() => deleteUser(user)}>Eliminar</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
