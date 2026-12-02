// Layout de Configuracion (rediseno 2026-12-02, mockup "Configuración", igual que SIGER y Evaluaciones): titulo "Configuración" comun
// arriba, menu lateral simple a la izquierda (cada seccion con su nombre y una linea de descripcion, sin iconos ni grupos) y el
// contenido a la derecha. App.jsx envuelve cada pantalla de /configuracion/* en este layout (las pantallas no lo importan).
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext.jsx';
import { usuarioTienePermiso } from '../../utils/permisos.js';
import p from '../../components/ui/Pagina.module.css';
import styles from './AccesosLayout.module.css';

// Usuarios/Roles: gateadas por permiso granular ('ver_usuarios'/'ver_roles') -- una cuenta con solo uno de los dos no debe ver un
// link al otro que igual la rebotaria via ProtectedRoute. Workflows, Proyectos y Frentes siguen 100% soloAdmin.
const SECCIONES = [
  { label: 'Usuarios', hint: 'Cuentas y su rol', to: '/configuracion/usuarios', permiso: 'ver_usuarios' },
  { label: 'Roles y permisos', hint: 'Qué puede hacer cada rol', to: '/configuracion/roles', permiso: 'ver_roles' },
  { label: 'Flujos de aprobación', hint: 'Pasos y desvíos', to: '/configuracion/workflows', soloAdmin: true },
  { label: 'Proyectos', hint: 'Obras y su código', to: '/configuracion/proyectos', soloAdmin: true },
  { label: 'Frentes y aprobadores', hint: 'Quién aprueba en cada frente', to: '/configuracion/frentes', soloAdmin: true },
  // Evaluaciones de contratistas (unificación 2026-12-02): gateadas por 'configurar_evaluaciones'.
  { label: 'Formatos de evaluación', hint: 'Criterios, pesos y escalas', to: '/configuracion/evaluaciones/formatos', permiso: 'configurar_evaluaciones' },
  { label: 'Parámetros de evaluación', hint: 'Semáforo, alertas y vigencia', to: '/configuracion/evaluaciones/parametros', permiso: 'configurar_evaluaciones' },
  { label: 'Áreas solicitantes', hint: 'Las pide la evaluación final', to: '/configuracion/evaluaciones/areas', permiso: 'configurar_evaluaciones' },
];

export function AccesosLayout({ children }) {
  const { usuario } = useAuth();
  const { pathname } = useLocation();
  const visible = (s) => (s.soloAdmin ? usuario?.esAdmin : usuario?.esAdmin || usuarioTienePermiso(usuario, s.permiso));
  // El diagrama de workflows necesita todo el ancho para el canvas.
  const esDiagrama = /\/configuracion\/workflows\/[^/]+$/.test(pathname);

  return (
    <div className={`${p.page} ${esDiagrama ? styles.paginaAncha : ''}`}>
      <div className={p.header}>
        <div className={p.headerText}>
          <h1 className={p.title}>Configuración</h1>
          <p className={p.subtitle}>Quién entra, qué puede hacer y quién aprueba en cada frente.</p>
        </div>
      </div>
      <div className={styles.body}>
        <nav className={styles.nav} aria-label="Secciones de Configuración">
          {SECCIONES.filter(visible).map(({ to, label, hint }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `${styles.navLink} ${isActive || pathname.startsWith(`${to}/`) ? styles.navLinkActive : ''}`}>
              <span className={styles.navLabel}>{label}</span>
              <span className={styles.navHint}>{hint}</span>
            </NavLink>
          ))}
        </nav>
        <div className={styles.content}>{children}</div>
      </div>
    </div>
  );
}
