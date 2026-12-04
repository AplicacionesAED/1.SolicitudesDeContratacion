import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext.jsx';
import App from './App.jsx';
import { AvisosProvider, ConfirmarProvider } from './components/estados/index.js';
// Inter alojada en el proyecto (sin Google Fonts): variable, eje de peso 100-900.
import '@fontsource-variable/inter';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      {/* Avisos (toasts) y "Confirmar acción" del estándar de estados: disponibles en toda la app con useAvisos()/useConfirmar(). */}
      <AvisosProvider>
        <ConfirmarProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ConfirmarProvider>
      </AvisosProvider>
    </BrowserRouter>
  </StrictMode>
);
