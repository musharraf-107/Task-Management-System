import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './auth/AuthContext';
import { TaskProvider } from './TaskContext';
import './index.css';
import "./styles/styles-with-sidebar.css";
import { ChatProvider } from './ChatContext';
import UsersGate from './UsersGate';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ChatProvider>
          <TaskProvider>
            <UsersGate>
              <App />
            </UsersGate>
          </TaskProvider>
        </ChatProvider>  
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);