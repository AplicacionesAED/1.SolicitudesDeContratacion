// Adaptado de la plantilla: `usuario.roles` es un array (no un `rol` string
// único) -- ver usuario.model.js. `soloAdmin` chequea `usuario.esAdmin`
// (resuelto por el backend contra roles.es_admin, no contra el string
// 'ADMIN' -- ver GET /usuarios/me#esAdmin, 2026-09-18); `permiso` (opcional)
// chequea uno o más slugs granulares vía
// utils/permisos.js, para rutas restringidas a una acción específica en vez
// de a todo el rol admin. `permiso` acepta un string (chequeo único) o un
// array de strings (chequeo OR -- ej. importar-historico ahora sirve tanto a
// quien puede crear solicitudes directas como a quien puede crear indirectas,
// sin un slug único que cubra ambas).
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import { usuarioTienePermiso } from '../utils/permisos.js';
import { ArranqueCarga, ContrasenaPendiente, CuentaDesactivada, SesionTerminada, SinAccesoApp, SinConexionArranque, SinPermiso, SinUsuarioApp } from '../components/estados/index.js';
import { detrasDelPortal, tipoBloqueo, urlLoginPortal, urlPortal } from '../components/estados/index.js';

// Sin el permiso se muestra "No tienes permiso" dentro del marco (antes se redirigia en silencio al inicio).
export function ProtectedRoute({ soloAdmin = false, permiso = null }) {
  const { usuario, cargando, errorConexion, bloqueo, modo, sesionTerminada, setSesionTerminada, logout, reintentar } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const conPortal = modo !== 'off' && detrasDelPortal;

  if (cargando) return <ArranqueCarga />;

  // No se pudo leer la sesion por un fallo de conexion (no por falta de sesion): se queda aqui y reintenta
  // solo, en vez de mandar al login.
  if (!usuario && errorConexion) return <SinConexionArranque onReintentar={reintentar} />;

  // La sesion termino mientras se usaba la app: se avisa y "Entrar de nuevo" vuelve a esta misma pagina despues del login.
  if (!usuario && sesionTerminada) {
    return (
      <SesionTerminada
        onEntrar={() => {
          if (conPortal) {
            window.location.assign(urlLoginPortal());
            return;
          }
          setSesionTerminada(false);
          navigate('/login', { replace: true, state: { from: location } });
        }}
      />
    );
  }

  // Entro por el portal, pero Contrataciones no lo deja pasar (cambio de contrasena pendiente en el portal, sin acceso en el portal o
  // sin usuario aqui): se explica y se ofrece salir.
  if (!usuario && bloqueo) {
    const tipo = tipoBloqueo(bloqueo);
    if (tipo === 'contrasena') return <ContrasenaPendiente />;
    const cerrarSesion = async () => {
      await logout();
      if (detrasDelPortal) window.location.assign(urlPortal('/login'));
    };
    if (tipo === 'desactivada') return <CuentaDesactivada onCerrarSesion={cerrarSesion} />;
    return tipo === 'sin-usuario' ? <SinUsuarioApp onCerrarSesion={cerrarSesion} /> : <SinAccesoApp onCerrarSesion={cerrarSesion} />;
  }
  if (!usuario) return <Navigate to="/login" state={{ from: location }} replace />;
  if (soloAdmin && !usuario.esAdmin) return <SinPermiso />;
  if (permiso) {
    const permisos = Array.isArray(permiso) ? permiso : [permiso];
    const tieneAlguno = permisos.some((p) => usuarioTienePermiso(usuario, p));
    if (!tieneAlguno) return <SinPermiso />;
  }

  return <Outlet />;
}
