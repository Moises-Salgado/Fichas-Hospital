import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">RT</div>
          <div>
            <strong>Radioterapia</strong>
            <span>Flujo Digital</span>
          </div>
        </div>

        <nav className="nav">
          <NavLink to="/">Dashboard</NavLink>
          <NavLink to="/pacientes">Pacientes</NavLink>
          {user?.role_name === 'Administrador' && <NavLink to="/usuarios">Usuarios</NavLink>}
          {user?.role_name === 'Administrador' && <NavLink to="/administracion">Administración</NavLink>}
        </nav>

        <div className="session-card">
          <strong>{user?.name}</strong>
          <span>{user?.role_name}</span>
          <button className="button secondary full" onClick={handleLogout}>Cerrar sesión</button>
        </div>
      </aside>

      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
