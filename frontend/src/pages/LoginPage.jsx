import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function LoginPage() {
  const [identifier, setIdentifier] = useState('admin@hospital.local');
  const [password, setPassword] = useState('Admin123!');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(identifier, password);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <section className="login-panel">
        <div className="login-info">
          <div className="brand-mark large">RT</div>
          <h1>Flujo Digital de Radioterapia</h1>
          <p>MVP funcional para digitalizar fichas, etapas, aprobaciones y trazabilidad clínica.</p>
        </div>

        <form className="card login-card" onSubmit={handleSubmit}>
          <h2>Iniciar sesión</h2>
          <label>
            Usuario o correo
            <input value={identifier} onChange={(event) => setIdentifier(event.target.value)} placeholder="admin@hospital.local" />
          </label>
          <label>
            Contraseña
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Contraseña" />
          </label>
          {error && <div className="alert error">{error}</div>}
          <button className="button primary full" disabled={loading}>{loading ? 'Ingresando...' : 'Ingresar'}</button>
          <p className="hint">Usuario demo precargado: admin@hospital.local / Admin123!</p>
        </form>
      </section>
    </div>
  );
}
