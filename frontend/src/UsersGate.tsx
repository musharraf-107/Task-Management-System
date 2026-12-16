import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from './auth/AuthContext';
import { loadUsers } from './data';

export default function UsersGate({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const userId = user?.id;
  const [loadedFor, setLoadedFor] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!userId) return;
    loadUsers()
      .then(() => {
        setError('');
        setLoadedFor(userId);
      })
      .catch((err: Error) => setError(err.message));
  }, [userId]);

  if (!userId || loadedFor === userId) return children;

  return (
    <div className="login">
      <p>{error || 'Loading...'}</p>
      {error && <button onClick={logout}>Log out</button>}
    </div>
  );
}