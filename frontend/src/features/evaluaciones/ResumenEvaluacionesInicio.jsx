// Cifras de evaluaciones en el Inicio de Contratación (revisión de OpenProject, HU-02: "contadores resumidos de contratos y
// evaluaciones" al ingresar). Solo para quien ve o registra evaluaciones; cada cifra lleva a donde se atiende.
import { Link } from 'react-router-dom';
import { InfoTooltip } from '../../components/ui/InfoTooltip.jsx';
import { evaluacionesApi } from '../../api/evaluaciones.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { usuarioTienePermiso } from '../../utils/permisos.js';
import { useCarga } from './comunes/hooks.js';
import { puntaje } from './comunes/formato.js';
import p from '../../components/ui/Pagina.module.css';
import l from './ListaEvaluaciones.module.css';

export function ResumenEvaluacionesInicio() {
  const { usuario } = useAuth();
  const puedeVer = usuarioTienePermiso(usuario, 'ver_evaluaciones') || usuarioTienePermiso(usuario, 'registrar_evaluaciones');
  const { data: r } = useCarga(() => (puedeVer ? evaluacionesApi.resumen() : Promise.resolve({ data: null })), [puedeVer]);
  if (!puedeVer || !r) return null;
  const nota = { color: 'var(--color-ink-muted)', fontSize: 'var(--text-data-size)' };
  const cifra = { fontSize: '1.75rem', fontWeight: 700, lineHeight: 1.2, color: 'inherit', textDecoration: 'none' };
  return (
    <section aria-label="Evaluaciones de contratistas" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>Evaluaciones de contratistas</h2>
        <Link to="/evaluaciones/tablero" className={p.link}>
          Ver tablero
        </Link>
      </div>
      <div className={`${p.kpis} ${l.kpisConTooltip}`}>
        <div className={p.kpi}>
          <span className={p.kpiLabel}>Finalizadas</span>
          <Link to="/evaluaciones" style={cifra}>
            {r.finalizadas}
          </Link>
          <span style={nota}>
            EI {r.porTipo.EI} · ES {r.porTipo.ES} · EF {r.porTipo.EF}
          </span>
        </div>
        <div className={p.kpi}>
          <span className={p.kpiLabel}>
            Promedio de evaluaciones <InfoTooltip text="Promedio simple de todas las evaluaciones finalizadas. El tablero muestra el promedio por compañía, que se calcula distinto." />
          </span>
          <span style={cifra}>{puntaje(r.promedio)}</span>
          <span style={nota}>{r.banda ? `de 500 · ${r.banda.nombre}` : 'sin evaluaciones'}</span>
        </div>
        <div className={p.kpi}>
          <span className={p.kpiLabel}>Para atender</span>
          <span className={`${l.pildora} ${r.criticas || r.eiVencidas ? l.CRITICO : l.MUY_CONFIABLE}`} style={{ alignSelf: 'flex-start' }}>
            {r.criticas || r.eiVencidas ? [r.criticas && `${r.criticas} ${r.criticas === 1 ? 'crítica' : 'críticas'}`, r.eiVencidas && `${r.eiVencidas} EI ${r.eiVencidas === 1 ? 'vencida' : 'vencidas'}`].filter(Boolean).join(' · ') : 'Nada pendiente'}
          </span>
          <span style={nota}>alertas sin atender del tablero</span>
        </div>
        <div className={p.kpi}>
          <span className={p.kpiLabel}>Contratos sin seguimiento</span>
          <Link to="/evaluaciones/tablero#sin-seguimiento" style={cifra}>
            {r.sinSeguimiento}
          </Link>
          <span style={nota}>{r.misBorradores ? `y ${r.misBorradores} borrador${r.misBorradores === 1 ? '' : 'es'} tuyo${r.misBorradores === 1 ? '' : 's'}` : 'vigentes, sin ES ni EF'}</span>
        </div>
      </div>
    </section>
  );
}
