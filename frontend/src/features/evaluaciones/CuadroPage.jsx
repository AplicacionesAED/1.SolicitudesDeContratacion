// Traído de la app Evaluaciones de Contratistas (unificación con Contratación, fase 5, 2026-12-02).
// Cuadro maestro: una fila por contrato -la solicitud- (o por compania + frente + etapa cuando la evaluacion no tiene solicitud), con la ultima EI de
// la compania, la ultima ES y EF, vencimiento de la EI y promedios por fila y por compania. Se exporta con las columnas de la base maestra.
import { Fragment, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronRight, Download, Search } from 'lucide-react';
import { tableroApi } from '../../api/evaluaciones.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { useCarga, useRetardo, useParametros, useOpciones } from './comunes/hooks.js';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { FilasEsqueleto } from '../../components/ui/Estados.jsx';
import { ErrorCarga, VacioSinDatos, VacioSinResultados } from '../../components/estados/index.js';
import { EspecialidadSelect, FrenteSelect, ProyectoSelect } from './comunes/selectores.jsx';
import { Filtros, Th, Una, useOrden } from './comunes/tabla.jsx';
import { BANDAS_LISTA, ESTADOS_OBRA, VENCIMIENTO_EI, fecha, fechaLarga, mensajeError, nit, nombrePropio, puntaje } from './comunes/formato.js';
import { bandaDe } from './comunes/puntaje.js';
import { usuarioTienePermiso } from '../../utils/permisos.js';
import { BackLink } from '../../components/ui/BackLink.jsx';
import p from '../../components/ui/Pagina.module.css';
import s from './Cuadro.module.css';

const FILTROS = ['q', 'especialidadId', 'proyectoId', 'frenteId', 'etapa', 'estadoEi', 'banda', 'mes', 'page'];
const SENTIDO_NATURAL = { reciente: 'desc', ei: 'desc', es: 'desc', ef: 'desc', promedio: 'desc', empresa: 'desc' };
// Nombre del frente sin el sufijo "(MACRO Ex)" que agrega el backend: el codigo ya dice el proyecto y la etapa.
const frenteCorto = (r) => (r.frente ?? '').replace(/\s*\([^)]*\)\s*$/, '');

// Filtro compacto con la etiqueta dentro del campo ("Frente: Todos"), como el mockup.
function Campo({ etiqueta, children }) {
  return (
    <label className={s.campo}>
      <span className={s.campoEtiqueta}>{etiqueta}:</span>
      {children}
    </label>
  );
}

// Puntaje de una celda: numero en negrita (rojo si es critico), enlazado a su evaluacion.
function Nota({ ev, cortes }) {
  if (!ev) return <span className={s.vacio}>—</span>;
  const critico = bandaDe(ev.puntaje, cortes)?.clave === 'CRITICO';
  return (
    <Link to={`/evaluaciones/${ev.id}`} className={`${s.nota} ${critico ? s.notaCritica : ''}`} title={`${ev.consecutivo ?? ''} ${bandaDe(ev.puntaje, cortes)?.nombre ?? ''}`.trim()}>
      {puntaje(ev.puntaje)}
    </Link>
  );
}

export default function CuadroPage() {
  const [params, setParams] = useSearchParams();
  const { usuario } = useAuth();
  const opciones = useOpciones();
  const prm = useParametros();
  const [exportando, setExportando] = useState(false);
  const [errorExport, setErrorExport] = useState(null);
  const [abiertas, setAbiertas] = useState(() => new Set());
  const orden = useOrden(params, setParams, { orden: 'reciente', dir: 'desc' }, SENTIDO_NATURAL);
  const f = Object.fromEntries(FILTROS.map((k) => [k, params.get(k) ?? '']));
  const q = useRetardo(f.q);
  const page = Number(f.page) || 1;
  const filtros = { q, especialidadId: f.especialidadId, proyectoId: f.proyectoId, frenteId: f.frenteId, etapa: f.etapa, estadoEi: f.estadoEi, banda: f.banda, mes: f.mes, orden: orden.orden, dir: orden.dir };
  const { data, cargando, error, recargar } = useCarga(() => tableroApi.cuadro({ ...filtros, page, pageSize: 50 }), [JSON.stringify(filtros), page]);
  const cortes = prm?.bandas;

  const poner = (campo, valor) => {
    const n = new URLSearchParams(params);
    if (valor === '' || valor === null || valor === undefined) n.delete(campo);
    else n.set(campo, valor);
    if (campo !== 'page') n.delete('page');
    setParams(n, { replace: true });
  };
  const alternar = (clave) =>
    setAbiertas((s) => {
      const n = new Set(s);
      if (n.has(clave)) n.delete(clave);
      else n.add(clave);
      return n;
    });

  async function exportar() {
    setErrorExport(null);
    setExportando(true);
    try {
      await tableroApi.exportarCuadro(filtros);
    } catch (e) {
      setErrorExport(mensajeError(e));
    } finally {
      setExportando(false);
    }
  }

  const activosMas = ['especialidadId', 'proyectoId', 'etapa', 'mes'].filter((k) => f[k]).length;

  return (
    <div className={p.page}>
      <BackLink to="/evaluaciones">Evaluaciones</BackLink>
      <div className={p.header}>
        <div className={p.headerText}>
          <h1 className={p.title}>Cuadro maestro</h1>
          <p className={p.subtitle}>La última evaluación inicial, de seguimiento y final de cada contrato. Solo cuentan las finalizadas.</p>
        </div>
        {usuarioTienePermiso(usuario, 'exportar_evaluaciones') && (
          <div className={p.actions}>
            <Button variant="secondary" onClick={exportar} disabled={exportando}>
              <Download size={16} aria-hidden="true" /> {exportando ? 'Exportando…' : 'Exportar a Excel'}
            </Button>
          </div>
        )}
      </div>
      {errorExport && <div className={p.error}>{errorExport}</div>}

      <div className={s.filtros}>
        <Filtros
          activosMas={activosMas}
          principales={
            <>
              <label className={s.buscador}>
                <Search size={16} aria-hidden="true" />
                <input type="search" aria-label="Filtrar el cuadro" placeholder="Contratista, NIT o solicitud" value={f.q} onChange={(e) => poner('q', e.target.value)} />
              </label>
              <Campo etiqueta="Frente">
                <FrenteSelect className={s.campoControl} frentes={opciones.frentes} value={Number(f.frenteId) || null} onChange={(v) => poner('frenteId', v)} vacio="Todos" />
              </Campo>
              <Campo etiqueta="Inicial">
                <select className={s.campoControl} title="Estado de la evaluación inicial" value={f.estadoEi} onChange={(e) => poner('estadoEi', e.target.value)}>
                  <option value="">Todas</option>
                  {Object.entries(VENCIMIENTO_EI).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.texto}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Semáforo">
                <select className={s.campoControl} title="Semáforo de la fila" value={f.banda} onChange={(e) => poner('banda', e.target.value)}>
                  <option value="">Todos</option>
                  {BANDAS_LISTA.map((b) => (
                    <option key={b.clave} value={b.clave}>
                      {b.nombre}
                    </option>
                  ))}
                </select>
              </Campo>
            </>
          }
          mas={
            <>
              <Campo etiqueta="Proyecto">
                <ProyectoSelect className={s.campoControl} proyectos={opciones.proyectos} value={Number(f.proyectoId) || null} onChange={(v) => poner('proyectoId', v)} />
              </Campo>
              <Campo etiqueta="Especialidad">
                <EspecialidadSelect className={s.campoControl} especialidades={opciones.especialidades} value={Number(f.especialidadId) || null} onChange={(v) => poner('especialidadId', v)} vacio="Todas" />
              </Campo>
              <Campo etiqueta="Etapa">
                <select className={s.campoControl} value={f.etapa} onChange={(e) => poner('etapa', e.target.value)}>
                  <option value="">Todas</option>
                  {Array.from({ length: 10 }, (_, i) => (
                    <option key={i} value={`E${i}`}>
                      Etapa {i}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Mes evaluado">
                <input className={s.campoControl} type="month" value={f.mes} onChange={(e) => poner('mes', e.target.value)} />
              </Campo>
            </>
          }
          acciones={
            params.toString() ? (
              <button type="button" className={`${p.limpiar} ${s.limpiar}`} onClick={() => setParams({}, { replace: true })}>
                Limpiar filtros
              </button>
            ) : null
          }
        />
      </div>

      <section className={p.lista}>
        <div className={p.tableWrap} data-lenis-prevent>
          <table className={`${p.table} ${s.tabla}`}>
            <thead>
              <tr>
                <Th col="contratista" orden={orden} className={p.fija} style={{ minWidth: 230 }}>
                  Contratista
                </Th>
                <Th col="solicitud" orden={orden} style={{ minWidth: 180 }}>
                  Solicitud
                </Th>
                <Th col="ei" orden={orden} title="Última EI de la compañía (vale un año)">
                  Inicial
                </Th>
                <Th col="es" orden={orden} align="right" title="Última ES del contrato">
                  Seguim.
                </Th>
                <Th col="ef" orden={orden} align="right" title="Última EF del contrato">
                  Final
                </Th>
                <Th col="promedio" orden={orden} align="right" className={s.sombra} title="Promedio de la última EI, ES y EF del contrato">
                  Contrato
                </Th>
                <Th col="empresa" orden={orden} align="right" className={s.sombra} title="Promedio de todas las filas de la compañía">
                  Compañía
                </Th>
                <th>En obra</th>
                <th aria-label="Detalle" />
              </tr>
            </thead>
            <tbody>
              {cargando && !data && <FilasEsqueleto columnas={9} />}
              {(data?.items ?? []).map((r) => {
                const venc = VENCIMIENTO_EI[r.vencimientoEi.estado];
                const abierta = abiertas.has(r.clave);
                const nombre = nombrePropio(r.contratista);
                const frente = r.frenteCodigo ? `${r.frenteCodigo} · ${frenteCorto(r)}` : frenteCorto(r) || '—';
                return (
                  <Fragment key={r.clave}>
                    <tr>
                      <td className={p.fija}>
                        <span className={p.dosLineas}>
                          {r.terceroId ? (
                            <Link to={`/terceros/${r.terceroId}`} className={p.link}>
                              <Una ancho={240} titulo={nombre}>{nombre}</Una>
                            </Link>
                          ) : (
                            <Una ancho={240} titulo={nombre} className={p.strong}>
                              {nombre}
                            </Una>
                          )}
                          <span>NIT {nit(r.nit)}</span>
                        </span>
                      </td>
                      <td>
                        <span className={p.dosLineas}>
                          {r.solicitudId ? (
                            <Link to={`/solicitudes/${r.solicitudId}`} className={s.contrato}>
                              {r.solicitud}
                            </Link>
                          ) : (
                            <span className={p.muted}>Sin solicitud</span>
                          )}
                          <span className={p.nowrap}>
                            <Una ancho={220} titulo={frente}>{frente}</Una>
                            {r.etapa && <span className={p.chipEtapa}>{r.etapa}</span>}
                          </span>
                        </span>
                      </td>
                      <td className={p.nowrap}>
                        <span className={s.inicial}>
                          <Nota ev={r.eiEmpresa} cortes={cortes} />
                          <span title={r.vencimientoEi.vence ? `${r.vencimientoEi.estado === 'VENCIDA' ? 'Venció' : 'Vence'} el ${fechaLarga(r.vencimientoEi.vence)}` : undefined}>
                            <Badge variant={venc.variante}>{venc.texto}</Badge>
                          </span>
                        </span>
                      </td>
                      <td className={p.num}>
                        <Nota ev={r.es} cortes={cortes} />
                      </td>
                      <td className={p.num}>
                        <Nota ev={r.ef} cortes={cortes} />
                      </td>
                      <td className={`${p.num} ${s.sombra}`} title={r.banda?.nombre}>
                        <strong>{puntaje(r.promedioFila)}</strong>
                      </td>
                      <td className={`${p.num} ${s.sombra}`} title={r.bandaEmpresa?.nombre}>
                        <span className={s.compania}>
                          <strong>{puntaje(r.promedioEmpresa)}</strong>
                          {r.promedioEmpresa != null && (
                            <span className={s.companiaBarra} aria-hidden="true">
                              <span style={{ width: `${Math.min(100, (r.promedioEmpresa / 500) * 100)}%`, background: r.bandaEmpresa?.color ?? 'var(--color-ink)' }} />
                            </span>
                          )}
                        </span>
                      </td>
                      <td className={`${p.nowrap} ${s.obra}`}>{ESTADOS_OBRA[r.estadoObra] ?? '—'}</td>
                      <td>
                        <button type="button" className={p.expandir} aria-expanded={abierta} aria-label={abierta ? 'Ocultar detalle' : 'Ver detalle'} onClick={() => alternar(r.clave)}>
                          {abierta ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </button>
                      </td>
                    </tr>
                    {abierta && (
                      <tr className={p.filaDetalle}>
                        <td colSpan={9}>
                          <dl className={p.detalleGrid}>
                            <div>
                              <dt>Especialidad</dt>
                              <dd>{r.especialidad ?? '—'}</dd>
                            </div>
                            <div>
                              <dt>Código de obra</dt>
                              <dd>{r.codigoObra ?? '—'}</dd>
                            </div>
                            <div>
                              <dt>Evaluador</dt>
                              <dd>{r.evaluador ? `${r.evaluador}${r.cedulaEvaluador ? ` · C.C. ${r.cedulaEvaluador}` : ''}` : '—'}</dd>
                            </div>
                            <div>
                              <dt>Evaluaciones en la fila</dt>
                              <dd>
                                {r.totalEvaluaciones} · última {fecha(r.ultimaFecha)}
                              </dd>
                            </div>
                            <div>
                              <dt>Vencimiento de la EI</dt>
                              <dd>{r.vencimientoEi.vence ? fecha(r.vencimientoEi.vence) : '—'}</dd>
                            </div>
                            {['EI', 'ES', 'EF'].map((t) =>
                              r.justificacion[t] ? (
                                <div key={t}>
                                  <dt>Justificación {t}</dt>
                                  <dd>{r.justificacion[t]}</dd>
                                </div>
                              ) : null
                            )}
                            {r.observaciones && (
                              <div style={{ gridColumn: '1 / -1' }}>
                                <dt>Observaciones</dt>
                                <dd>{r.observaciones}</dd>
                              </div>
                            )}
                          </dl>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          {!cargando && error && <ErrorCarga titulo="No se pudo cargar el cuadro de evaluaciones." mensaje={error.message} onReintentar={recargar} />}
          {!cargando && !error && !data?.items?.length &&
            (FILTROS.some((k) => k !== 'page' && f[k]) ? (
              <VacioSinResultados titulo="Ningún contratista coincide con estos filtros" texto="Prueba con otro término o quita algún filtro. El cuadro solo cuenta evaluaciones finalizadas." onLimpiar={() => setParams({}, { replace: true })} />
            ) : (
              <VacioSinDatos titulo="Todavía no hay evaluaciones finalizadas" texto="Cuando se finalice una, aparecerá aquí." />
            ))}
        </div>
        {data && data.total > 0 && (
          <div className={s.pie}>
            <span>
              {data.total} {data.total === 1 ? 'contrato' : 'contratos'} con evaluaciones finalizadas · un borrador no aparece hasta finalizarlo · la EI que vale es la última de la compañía
            </span>
            <span>“Contrato” promedia sus últimas evaluaciones; “Compañía”, todas las de la empresa. Despliega una fila para ver especialidad, evaluador y justificaciones.</span>
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(n) => poner('page', n)} />
          </div>
        )}
      </section>
    </div>
  );
}

