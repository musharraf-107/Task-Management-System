import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext';

interface GoogleId {
  initialize: (options: {
    client_id: string;
    callback: (response: { credential: string }) => void;
  }) => void;
  renderButton: (element: HTMLElement, options: { theme: string; size: string; width: number }) => void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

const CLIENT_ID: string | undefined = import.meta.env.VITE_GOOGLE_CLIENT_ID;

export default function Login() {
  const { loginWithGoogle } = useAuth();
  const buttonRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(CLIENT_ID ? '' : 'VITE_GOOGLE_CLIENT_ID is missing in .env');

  useEffect(() => {
    if (!CLIENT_ID) return;

    const showButton = () => {
      if (!window.google || !buttonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: ({ credential }) => {
          setError('');
          loginWithGoogle(credential).catch((err: Error) => setError(err.message));
        },
      });
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: 'outline',
        size: 'large',
        width: 280,
      });
    };

    if (window.google) {
      showButton();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = showButton;
    script.onerror = () => setError('Google script load nahi hua. Internet check karo.');
    document.head.appendChild(script);

    return () => {
      script.onload = null;
    };
  }, [loginWithGoogle]);

  return (
    <div className="login">
      <h1>Task Management System</h1>
      <div ref={buttonRef} className="google-button" />
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}