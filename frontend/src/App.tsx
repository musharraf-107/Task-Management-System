import type React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import Layout from './components/Layout';
import Chat from './pages/Chat';
import CreateTask from './pages/CreateTask';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import Organization from './pages/Organization';
import Tasks from './pages/Tasks';
import { menu } from './permissions';

const pages: Record<string, React.ReactNode> = {
  '/': <Dashboard />,
  '/tasks': <Tasks />,
  '/create': <CreateTask />,
  '/chat': <Chat />,
  '/organization': <Organization />,
};

export default function App() {
  const { user } = useAuth();
  if (!user) return <Login />;

  const allowed = menu.filter((m) => !m.roles || m.roles.includes(user.role));

  return (
    <Routes>
      <Route element={<Layout />}>
        {allowed.map((m) => (
          <Route key={m.path} path={m.path} element={pages[m.path]} />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}