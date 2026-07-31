import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import Dashboard from './pages/Dashboard';
import ClientList from './pages/ClientList';
import ClientForm from './pages/ClientForm';
import ClientDetail from './pages/ClientDetail';
import LicenseList from './pages/LicenseList';
import LicenseGenerator from './pages/LicenseGenerator';
import LicenseDetail from './pages/LicenseDetail';
import AuditReport from './pages/AuditReport';
import HeartbeatMonitor from './pages/HeartbeatMonitor';
import RevenueDashboard from './pages/RevenueDashboard';
import CustomerHealth from './pages/CustomerHealth';
import SettingsPage from './pages/SettingsPage';
import FleetHealth from './pages/FleetHealth';
import WhiteLabelRegistry from './pages/WhiteLabelRegistry';
import UserManagement from './pages/UserManagement';
import ChangePassword from './pages/ChangePassword';

function ProtectedRoute({ children }) {
  const token = localStorage.getItem('token');
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function Sidebar() {
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem('token');
    navigate('/login');
  };

  const links = [
    { to: '/', label: 'Dashboard', icon: 'grid' },
    { to: '/clients', label: 'Clients', icon: 'users' },
    { to: '/licenses', label: 'Licenses', icon: 'key' },
    { to: '/licenses/new', label: 'Generate License', icon: 'plus-circle' },
    { to: '/heartbeats', label: 'Instance Health', icon: 'heartbeat' },
    { to: '/fleet', label: 'Fleet Health', icon: 'fleet' },
    { to: '/revenue', label: 'Revenue', icon: 'dollar' },
    { to: '/customer-health', label: 'Customer Health', icon: 'health' },
    { to: '/white-label', label: 'White-Label Registry', icon: 'lock' },
    { to: '/audit', label: 'Audit & Compliance', icon: 'shield' },
    { to: '/users', label: 'Users', icon: 'users' },
    { to: '/settings', label: 'Settings', icon: 'settings' },
  ];

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <h2>Revexl</h2>
        <span className="sidebar-subtitle">License Server</span>
      </div>
      <nav className="sidebar-nav">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === '/'}
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
          >
            <span className="sidebar-icon">{getIcon(link.icon)}</span>
            {link.label}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-footer">
        {/* Portal is the SSO front door for the whole RESS stack. When a user
            landed here via /sso/handoff/licenses they need a one-click way
            back — matches the "Back to Portal" link RTP already has. If
            REACT_APP_PORTAL_URL isn't set (running ELS standalone), default
            to :5173 in dev; prod builds set it to the deployed portal URL. */}
        <a
          className="btn btn-outline sidebar-back-portal"
          href={process.env.REACT_APP_PORTAL_URL || 'http://localhost:5173'}
        >
          ← Portal
        </a>
        <button className="btn btn-outline sidebar-logout" onClick={handleLogout}>
          Logout
        </button>
      </div>
    </aside>
  );
}

function getIcon(name) {
  const icons = {
    'grid': '\u25A6',
    'users': '\u263B',
    'key': '\u26BF',
    'plus-circle': '\u2295',
    'heartbeat': '\u2665',
    'fleet': '\u2630',
    'dollar': '\u0024',
    'health': '\u2764',
    'lock': '\u26BF',
    'shield': '\u26E8',
    'settings': '\u2699',
  };
  return icons[name] || '\u25CF';
}

function Layout({ children }) {
  return (
    <div className="app-layout">
      <Sidebar />
      <main className="main-content">
        {children}
      </main>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout><Dashboard /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/clients"
          element={
            <ProtectedRoute>
              <Layout><ClientList /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/clients/new"
          element={
            <ProtectedRoute>
              <Layout><ClientForm /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/clients/:id"
          element={
            <ProtectedRoute>
              <Layout><ClientDetail /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/clients/:id/edit"
          element={
            <ProtectedRoute>
              <Layout><ClientForm /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/licenses"
          element={
            <ProtectedRoute>
              <Layout><LicenseList /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/licenses/new"
          element={
            <ProtectedRoute>
              <Layout><LicenseGenerator /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/licenses/:id"
          element={
            <ProtectedRoute>
              <Layout><LicenseDetail /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/heartbeats"
          element={
            <ProtectedRoute>
              <Layout><HeartbeatMonitor /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/fleet"
          element={
            <ProtectedRoute>
              <Layout><FleetHealth /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/revenue"
          element={
            <ProtectedRoute>
              <Layout><RevenueDashboard /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/customer-health"
          element={
            <ProtectedRoute>
              <Layout><CustomerHealth /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/white-label"
          element={
            <ProtectedRoute>
              <Layout><WhiteLabelRegistry /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/audit"
          element={
            <ProtectedRoute>
              <Layout><AuditReport /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <Layout><SettingsPage /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/users"
          element={
            <ProtectedRoute>
              <Layout><UserManagement /></Layout>
            </ProtectedRoute>
          }
        />
        {/* Change-password is intentionally outside Layout so the forced-change
            flow takes the whole viewport and the sidebar/nav links are hidden. */}
        <Route
          path="/change-password"
          element={
            <ProtectedRoute>
              <ChangePassword />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
