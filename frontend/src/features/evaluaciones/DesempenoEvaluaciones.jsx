// Desempeño en evaluaciones de un tercero o de una solicitud (unificación con Evaluaciones, fase 4, 2026-12-02). Va en la ficha del
// tercero y en el detalle de la solicitud completada: promedio y banda, estado de la evaluación inicial (EI) del tercero, alerta
// crítica, las evaluaciones y el botón para evaluar. Solo se muestra a quien ve o registra evaluaciones.
import { Link, useNavigate } from 'react-router-dom';
import { ClipboardCheck } from 'lucide-react';
import { evaluacionesApi } from '../../api/evaluaciones.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { usuarioTienePermiso } from '../../utils/permisos.js';
import { Button } from '../../components/ui/Button.jsx';
import { useCarga } from './comunes/hooks.js';
import { TipoChip } from './comunes/dominio.jsx';
import { fechaCorta, puntaje } from './comunes/formato.js';
import p from '../../components/ui/Pagina.module.css';
import l from './ListaEvaluaciones.module.css';

const BANDA_CORTA = { MUY_CONFIABLE: 'Muy confiable', CONFIABLE: 'Confiable', ACEPTABLE: 'Aceptable', CRITICO: 'Crítico' };
const ESTADO_EI = {
  VIGENTE: ['MUY_CONFIABLE', 'EI vigente'],
  POR_VENCER: ['ACEPTABLE', 'EI por vencer'],
  VENCIDA: ['CRITICO', 'EI vencida'],
  SIN_EI: ['BORRADOR', 'Sin EI'],
};

export function DesempenoEvaluaciones({ terceroId, solicitudId }) {
  const { usuario } = useAuth();
  const navigate = useNavigate();
  const puedeVer = usuarioTienePermiso(usuario, 'ver_evaluaciones') || usuarioTienePermiso(usuario, 'registrar_evaluaciones');
  const puedeRegistrar = usuarioTienePermiso(usuario, 'registrar_evaluaciones');
  const { data, error } = useCarga(
    () => (puedeVer ? evaluacionesApi.desempeno({ terceroId, solicitudId }) : Promise.resolve({ data: null })),
    [terceroId, solicitudId, puedeVer]
  );
  if (!puedeVer) return null;

  const ei = data?.evaluacionInicial;
  const [claseEi, textoEi] = ESTADO_EI[ei?.estado] ?? ESTADO_EI.SIN_EI;
  const nueva = solicitudId ? `/evaluaciones/nueva?tipo=ES&solicitudId=${solicitudId}` : `/evaluaciones/nueva?terceroId=${terceroId}`;

  return (
    <section className={p.lista}>
      <div className={p.listaCabeza}>
        <h2 className={p.listaTitulo}>{solicitudId ? 'Evaluaciones del contrato' : 'Desempeño en evaluaciones'}</h2>
        {puedeRegistrar && (
          <Button variant="secondary" onClick={() => navigate(nueva)}>
            <ClipboardCheck size={16} aria-hidden="true" /> Evaluar
          </Button>
        )}
      </div>
      {error && <div className={p.error}>{error.message}</div>}
      {data && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '0 24px 14px' }}>
          <span className={`${l.pildora} ${data.banda ? l[data.banda.clave] : l.BORRADOR}`} title={data.banda?.nombre}>
            {data.promedio === null ? 'Sin evaluaciones finalizadas' : `Promedio ${puntaje(data.promedio)} · ${BANDA_CORTA[data.banda?.clave] ?? ''}`}
          </span>
          <span className={`${l.pildora} ${l[claseEi]}`} title={ei?.vence ? `Vence el ${fechaCorta(ei.vence)}` : undefined}>
            {textoEi}
            {ei?.vence ? ` · ${ei.dias < 0 ? `venció ${fechaCorta(ei.vence)}` : `vence ${fechaCorta(ei.vence)}`}` : ''}
          </span>
          {data.alertaCritica && (
            <span className={`${l.pildora} ${l.CRITICO}`}>
              Alerta: {data.alertaCritica.racha} seguidas bajo {data.alertaCritica.umbral}
            </span>
          )}
        </div>
      )}
      {data && data.evaluaciones.length === 0 ? (
        <p style={{ margin: 0, padding: '0 24px 20px', color: 'var(--color-ink-muted)' }}>{solicitudId ? 'Este contrato todavía no tiene evaluaciones.' : 'Este tercero todavía no tiene evaluaciones.'}</p>
      ) : (
        data && (
          <div className={p.tableWrap} data-lenis-prevent>
            <table className={p.table}>
              <thead>
                <tr>
                  <th>Evaluación</th>
                  <th>Fecha</th>
                  <th>Puntaje</th>
                  <th>Resultado</th>
                </tr>
              </thead>
              <tbody>
                {data.evaluaciones.map((e) => {
                  const borrador = e.estado === 'BORRADOR';
                  return (
                    <tr key={e.id} className={p.rowLink} onClick={() => navigate(`/evaluaciones/${e.id}`)}>
                      <td>
                        <div className={p.celda}>
                          <TipoChip tipo={e.tipo} />
                          <span className={p.celdaTexto}>
                            <Link to={`/evaluaciones/${e.id}`} className={l.nombre} onClick={(ev) => ev.stopPropagation()}>
                              {e.consecutivo ?? 'Borrador'}
                            </Link>
                            <span className={l.secundario}>{e.solicitud?.consecutivo ?? 'sin solicitud'}</span>
                          </span>
                        </div>
                      </td>
                      <td className={p.nowrap}>{fechaCorta(e.fecha)}</td>
                      <td>
                        <span className={l.puntaje}>{borrador ? '—' : puntaje(e.puntaje)}</span>
                      </td>
                      <td>
                        {borrador ? (
                          <span className={`${l.pildora} ${l.BORRADOR}`}>Borrador</span>
                        ) : e.banda ? (
                          <span className={`${l.pildora} ${l[e.banda.clave]}`}>{BANDA_CORTA[e.banda.clave]}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}
    </section>
  );
}

// Aviso al elegir contratista en una solicitud nueva: EI vencida o alerta crítica (solo avisa, no bloquea; decisión del usuario).
// Lo ve cualquier usuario: el endpoint /evaluaciones/aviso no pide permisos de evaluaciones.
export function AvisoEvaluacionTercero({ terceroId }) {
  const { data } = useCarga(() => (terceroId ? evaluacionesApi.aviso(terceroId) : Promise.resolve({ data: null })), [terceroId]);
  if (!data) return null;
  const vencida = data.evaluacionInicial?.estado === 'VENCIDA';
  if (!vencida && !data.alertaCritica) return null;
  const partes = [
    vencida && `su evaluación inicial venció el ${fechaCorta(data.evaluacionInicial.vence)}`,
    data.alertaCritica && `lleva ${data.alertaCritica.racha} evaluaciones seguidas por debajo de ${data.alertaCritica.umbral} puntos (promedio ${puntaje(data.alertaCritica.promedioRacha)})`,
  ].filter(Boolean);
  return (
    <p role="status" style={{ margin: 0, padding: '10px 12px', borderRadius: 8, background: 'var(--color-warning-surface)', color: 'var(--color-warning-ink)', fontSize: 'var(--text-data-size)' }}>
      <strong>Ojo con este contratista:</strong> {partes.join(' y ')}. Puedes seguir con la solicitud.
    </p>
  );
}
