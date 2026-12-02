// Traído de la app Evaluaciones de Contratistas (unificación con Contratación, fase 5, 2026-12-02).
// Tablero de control: indicadores, semaforo de companias, evaluaciones por mes y tipo, puntaje por norma ISO (con las respuestas reales
// de cada criterio), desempeno por contratista / especialidad / frente / etapa y alertas (desempeno critico, vencimiento de la EI y
// contratos vigentes sin EI vigente).
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import Chart from 'react-apexcharts';
import { tableroApi } from '../../api/evaluaciones.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { usuarioTienePermiso } from '../../utils/permisos.js';
import { useCarga, useOpciones } from './comunes/hooks.js';
import { Badge } from '../../components/ui/Badge.jsx';
import { Field, Select, TextInput } from '../../components/ui/Field.jsx';
import { InfoTooltip } from '../../components/ui/InfoTooltip.jsx';
import { Puntaje } from './comunes/dominio.jsx';
import { EspecialidadSelect, FrenteSelect, ProyectoSelect } from './comunes/selectores.jsx';
import { BANDAS_LISTA, TIPOS, fecha, fechaLarga, hoyISO, nit, nombrePropio, puntaje } from './comunes/formato.js';
import { bandaDe } from './comunes/puntaje.js';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { BackLink } from '../../components/ui/BackLink.jsx';
import p from '../../components/ui/Pagina.module.css';
import s from './Tablero.module.css';

const FILTROS = ['especialidadId', 'proyectoId', 'frenteId', 'etapa', 'tipo', 'desde', 'hasta'];
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

// Periodo del segmentado: fija `desde` N meses atras (sin `hasta`); "Todo" quita ambas fechas.
const PERIODOS = [
  { key: '3', label: '3 meses', meses: 3 },
  { key: '12', label: '12 meses', meses: 12 },
  { key: 'todo', label: 'Todo', meses: null },
];
function haceMeses(n) {
  const [a, m, d] = hoyISO().split('-').map(Number);
  const x = new Date(Date.UTC(a, m - 1 - n, 1));
  const ultimo = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(d, ultimo));
  return x.toISOString().slice(0, 10);
}

// Ultimos 6 meses calendario (hasta la fecha "hasta" o hoy), con 0 en los meses sin evaluaciones.
function ultimosSeisMeses(porMes, hasta) {
  const [a, m] = (hasta || hoyISO()).split('-').map(Number);
  const datos = new Map(porMes.map((x) => [x.mes, x]));
  return Array.from({ length: 6 }, (_, i) => {
    const x = new Date(Date.UTC(a, m - 6 + i, 1));
    const mes = x.toISOString().slice(0, 7);
    const d = datos.get(mes);
    return { mes, etiqueta: MESES[x.getUTCMonth()], total: d ? d.EI + d.ES + d.EF : 0, d };
  });
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

function Tendencia({ t }) {
  const simbolo = t.direccion === 'SUBE' ? '↑' : t.direccion === 'BAJA' ? '↓' : '=';
  return (
    <span className={`${s.tendencia} ${s[`t${t.direccion}`]}`} title={`Último mes ${puntaje(t.actual)} vs anterior ${puntaje(t.anterior)}`}>
      {simbolo} {puntaje(Math.abs(t.delta)).replace(/,0$/, '')}
    </span>
  );
}

// Lista de grupos (contratista, frente, especialidad, etapa): nombre, tendencia y puntaje, barra de su banda y "banda · N evaluaciones".
function ListaGrupos({ items, cortes, nombre = (g) => g.nombre, enlace, vacio = 'Sin datos.' }) {
  const [todos, setTodos] = useState(false);
  if (!items.length) return <p className={p.empty}>{vacio}</p>;
  const visibles = todos ? items : items.slice(0, 6);
  return (
    <>
      {visibles.map((g) => {
        const banda = bandaDe(g.promedio, cortes);
        const texto = nombre(g);
        return (
          <div key={g.clave} className={s.grupo}>
            <div className={s.grupoCabeza}>
              <strong className={s.grupoNombre} title={texto}>
                {enlace ? enlace(g, texto) : texto}
              </strong>
              <span className={s.grupoValor}>
                {g.tendencia && <Tendencia t={g.tendencia} />} <strong>{puntaje(g.promedio)}</strong>
              </span>
            </div>
            <span className={s.grupoBarra} aria-hidden="true">
              <span style={{ width: `${Math.min(100, ((g.promedio ?? 0) / 500) * 100)}%`, background: banda?.color ?? '#5b6673' }} />
            </span>
            <span className={s.grupoPie}>
              {banda?.nombre ?? 'Sin dato'} · {plural(g.evaluaciones, 'evaluación', 'evaluaciones')}
            </span>
          </div>
        );
      })}
      {items.length > 6 && (
        <button type="button" className={s.verTodos} onClick={() => setTodos((v) => !v)}>
          {todos ? 'Ver menos' : `Ver los ${items.length}`}
        </button>
      )}
    </>
  );
}

// Dona del semáforo con ApexCharts. La leyenda con las cifras va aparte (lista al lado), por eso la del gráfico está apagada.
function Dona({ valores, colores, nombres, total, etiqueta }) {
  const options = {
    chart: { type: 'donut', fontFamily: 'inherit', animations: { enabled: !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches } },
    labels: nombres,
    colors: colores,
    stroke: { width: 3, colors: ['#fff'] },
    dataLabels: { enabled: false },
    legend: { show: false },
    plotOptions: {
      pie: {
        donut: {
          size: '68%',
          labels: {
            show: true,
            total: { show: true, showAlways: true, label: etiqueta, fontFamily: 'inherit', fontSize: '13px', color: 'var(--color-ink-muted)', formatter: () => total },
            value: { fontFamily: 'inherit', fontSize: '26px', fontWeight: 700, color: 'var(--color-ink)' },
          },
        },
      },
    },
    states: { hover: { filter: { type: 'darken', value: 0.1 } }, active: { filter: { type: 'none' } } },
    tooltip: { theme: 'light', y: { formatter: (v) => `${v} (${total ? Math.round((v / total) * 100) : 0} %)` } },
  };
  return (
    <div role="img" aria-label={`${total} ${etiqueta}: ${nombres.map((n, i) => `${n} ${valores[i]}`).join(', ')}`} style={{ width: 220 }}>
      <Chart options={options} series={valores} type="donut" height={220} width={220} />
    </div>
  );
}

export default function TableroPage() {
  const [params, setParams] = useSearchParams();
  const { hash } = useLocation();
  const opciones = useOpciones();
  const [vista, setVista] = useState('especialidad');
  const f = Object.fromEntries(FILTROS.map((k) => [k, params.get(k) ?? '']));
  const { data: d, cargando, error, recargar } = useCarga(() => tableroApi.tablero(f), [JSON.stringify(f)]);
  const { usuario } = useAuth();
  const puedeMarcar = usuarioTienePermiso(usuario, 'registrar_evaluaciones');
  // Estado de atención de una alerta (revisión de OpenProject, HU-31).
  const marcar = async (clave, atendida) => {
    await tableroApi.marcarAlerta(clave, atendida);
    recargar();
  };
  const otrosFiltros = ['especialidadId', 'proyectoId', 'frenteId', 'etapa', 'tipo'].filter((k) => f[k]).length;
  const periodo = PERIODOS.find((x) => (x.meses ? !f.hasta && f.desde === haceMeses(x.meses) : !f.desde && !f.hasta))?.key ?? null;
  const [verFiltros, setVerFiltros] = useState(otrosFiltros > 0 || (!!(f.desde || f.hasta) && !periodo));

  useEffect(() => {
    if ((hash === '#alertas' || hash === '#sin-seguimiento') && d) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
  }, [hash, d]);

  const poner = (campo, valor) => {
    const n = new URLSearchParams(params);
    if (valor === '' || valor === null || valor === undefined) n.delete(campo);
    else n.set(campo, valor);
    setParams(n, { replace: true });
  };

  const elegirPeriodo = (key) => {
    const n = new URLSearchParams(params);
    const meses = PERIODOS.find((x) => x.key === key)?.meses;
    n.delete('hasta');
    if (meses) n.set('desde', haceMeses(meses));
    else n.delete('desde');
    setParams(n, { replace: true });
  };

  // Codigo de obra de cada frente (para "BE1-020 · Amenidades").
  const codigoFrente = useMemo(() => new Map(opciones.frentes.map((x) => [x.id, x.codigo])), [opciones.frentes]);

  const cortes = d?.parametros?.bandas;
  const totalSemaforo = d ? Object.values(d.semaforo).reduce((a, b) => a + b, 0) : 0;
  const meses = d ? ultimosSeisMeses(d.porMes, f.hasta) : [];
  const maxMes = Math.max(1, ...meses.map((m) => m.total));

  // "Qué atender": desempeño crítico y EI vencida o por vencer (todo el historial, sin filtros de fecha).
  const atender = d
    ? [
        ...d.alertas.criticas.map((a) => {
          const todasEs = a.evaluaciones.every((e) => e.tipo === 'ES');
          return {
            clave: a.clave,
            atendida: a.atendida,
            contratista: a.contratista,
            to: a.terceroId ? `/terceros/${a.terceroId}` : `/evaluaciones/${a.evaluaciones[a.evaluaciones.length - 1]?.id}`,
            motivo: `${a.racha} ${todasEs ? 'seguimientos' : 'evaluaciones'} seguid${todasEs ? 'os' : 'as'} por debajo de ${d.parametros.alertaCritica.umbral}`,
            detalle: `Promedio ${puntaje(a.promedioRacha)} · ${a.evaluaciones.map((e) => `${e.tipo} ${puntaje(e.puntaje)}`).join(', ')} · última ${fecha(a.ultimaFecha)}`,
            estado: 'Crítico',
            variante: 'danger',
          };
        }),
        ...d.alertas.vencimientos.map((v) => ({
          clave: v.clave,
          atendida: v.atendida,
          contratista: v.contratista,
          to: v.terceroId ? `/terceros/${v.terceroId}` : `/evaluaciones/${v.evaluacionId}`,
          motivo: v.estado === 'VENCIDA' ? `Evaluación inicial vencida el ${fechaLarga(v.vence)}` : `Evaluación inicial vence el ${fechaLarga(v.vence)}`,
          detalle: `EI del ${fecha(v.fechaEi)} (${puntaje(v.puntajeEi)})`,
          estado: v.estado === 'VENCIDA' ? 'Vencida' : v.dias === 0 ? 'Hoy' : `En ${plural(v.dias, 'día', 'días')}`,
          variante: v.estado === 'VENCIDA' ? 'danger' : 'warning',
        })),
      ]
    : [];

  const grupos = { especialidad: d?.porEspecialidad ?? [], etapa: d?.porEtapa ?? [] };

  return (
    <div className={p.page}>
      <BackLink to="/evaluaciones">Evaluaciones</BackLink>
      <div className={p.header}>
        <div className={p.headerText}>
          <h1 className={p.title}>Tablero</h1>
          <p className={p.subtitle}>Cómo va el desempeño de los contratistas y qué necesita atención.</p>
        </div>
        <div className={p.actions}>
          <button type="button" className={`${s.botonFiltros} ${verFiltros ? s.botonFiltrosActivo : ''}`} aria-expanded={verFiltros} onClick={() => setVerFiltros((v) => !v)}>
            <SlidersHorizontal size={15} aria-hidden="true" /> Filtros
            {otrosFiltros > 0 && <span className={s.contador}>{otrosFiltros}</span>}
          </button>
          <div role="group" aria-label="Periodo" className={s.periodo}>
            {PERIODOS.map((x) => (
              <button key={x.key} type="button" aria-pressed={periodo === x.key} className={periodo === x.key ? s.periodoActivo : ''} onClick={() => elegirPeriodo(x.key)}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {verFiltros && (
        <section className={p.card}>
          <div className={p.filters}>
            <Field label="Especialidad">{(a) => <EspecialidadSelect {...a} especialidades={opciones.especialidades} value={Number(f.especialidadId) || null} onChange={(v) => poner('especialidadId', v)} vacio="Todas" />}</Field>
            <Field label="Proyecto">{(a) => <ProyectoSelect {...a} proyectos={opciones.proyectos} value={Number(f.proyectoId) || null} onChange={(v) => poner('proyectoId', v)} />}</Field>
            <Field label="Frente">{(a) => <FrenteSelect {...a} frentes={opciones.frentes} value={Number(f.frenteId) || null} onChange={(v) => poner('frenteId', v)} vacio="Todos" />}</Field>
            <Field label="Etapa">
              {(a) => (
                <Select {...a} value={f.etapa} onChange={(e) => poner('etapa', e.target.value)}>
                  <option value="">Todas</option>
                  {Array.from({ length: 10 }, (_, i) => (
                    <option key={i} value={`E${i}`}>
                      Etapa {i}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Tipo">
              {(a) => (
                <Select {...a} value={f.tipo} onChange={(e) => poner('tipo', e.target.value)}>
                  <option value="">Todos</option>
                  {Object.entries(TIPOS).map(([k, t]) => (
                    <option key={k} value={k}>
                      {k} · {t.nombre}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Desde">{(a) => <TextInput {...a} type="date" value={f.desde} onChange={(e) => poner('desde', e.target.value)} />}</Field>
            <Field label="Hasta">{(a) => <TextInput {...a} type="date" value={f.hasta} onChange={(e) => poner('hasta', e.target.value)} />}</Field>
            {params.toString() && (
              <button type="button" className={p.limpiar} onClick={() => setParams({}, { replace: true })}>
                Limpiar filtros
              </button>
            )}
          </div>
          <p className={p.muted}>Sobre las evaluaciones finalizadas. Las alertas miran todo el historial, sin filtros de fecha.</p>
        </section>
      )}

      {error && <div className={p.error}>{error.message}</div>}
      {cargando && !d && <p className={p.loading}>Cargando…</p>}
      {d && (
        <>
          <section className={s.resumen} aria-label="Resumen">
            <div>
              <span className={s.resumenEtiqueta}>
                Promedio por compañía <InfoTooltip text={`Promedio de los promedios de cada compañía (cada compañía pesa igual), con la última EI, ES y EF de cada contrato, como en la base maestra. Por eso no coincide con el promedio de evaluaciones de la lista y del Inicio, que promedia todas las evaluaciones. ${plural(d.kpis.contratistas, 'compañía', 'compañías')} · ${plural(d.kpis.evaluaciones, 'evaluación', 'evaluaciones')} · ${d.kpis.filas} filas del cuadro maestro.`} />
              </span>
              <span className={`${s.resumenValor} ${s.resumenValorGrande}`}>{puntaje(d.kpis.promedioGeneral)}</span>
              <span className={s.resumenPie}>de 500{d.kpis.bandaGeneral ? ` · ${d.kpis.bandaGeneral.nombre.split(' /')[0]}` : ''}</span>
            </div>
            {[
              ['EI', 'Inicial'],
              ['ES', 'Seguimiento'],
              ['EF', 'Final'],
            ].map(([t, etiqueta]) => (
              <div key={t}>
                <span className={s.resumenEtiqueta} title={TIPOS[t].nombre}>
                  {etiqueta}
                </span>
                <span className={s.resumenValor}>{puntaje(d.porTipo[t].promedio)}</span>
                <span className={s.resumenPie}>{plural(d.porTipo[t].total, 'evaluación', 'evaluaciones')}</span>
              </div>
            ))}
          </section>

          {/* Dos columnas que apilan sus tarjetas por separado: así una tarjeta corta no deja hueco al lado de una larga. */}
          <div className={s.columnas}>
            <div className={s.columna}>
              <section className={p.card}>
                <div className={p.cardHeader}>
                  <h2 className={p.cardTitle}>Evaluaciones por mes</h2>
                  <span className={p.muted}>Últimos 6 meses</span>
                </div>
                <div className={s.barras} role="img" aria-label={meses.map((m) => `${m.etiqueta} ${m.total}`).join(', ')}>
                  {meses.map((m) => (
                    <div key={m.mes} className={s.barraCol} title={m.d ? `EI ${m.d.EI} · ES ${m.d.ES} · EF ${m.d.EF}${m.d.promedio != null ? ` · promedio ${puntaje(m.d.promedio)}` : ''}` : 'Sin evaluaciones'}>
                      <span className={s.barraNumero}>{m.total}</span>
                      <span className={`${s.barraMes} ${m.total ? '' : s.barraVacia}`} style={{ height: m.total ? `${(m.total / maxMes) * 132}px` : '2px' }} />
                    </div>
                  ))}
                </div>
                <div className={s.barrasEje}>
                  {meses.map((m) => (
                    <span key={m.mes}>{m.etiqueta}</span>
                  ))}
                </div>
              </section>

              <section className={`${p.card} ${s.lista}`}>
                <h2 className={p.cardTitle}>Por contratista</h2>
                <ListaGrupos
                  items={d.porContratista}
                  cortes={cortes}
                  nombre={(g) => nombrePropio(g.nombre)}
                  enlace={(g, texto) => (g.terceroId ? <Link to={`/terceros/${g.terceroId}`} className={s.grupoEnlace}>{texto}</Link> : texto)}
                />
                <p className={s.nota}>Tendencia: promedio del último mes con evaluaciones frente al anterior.</p>
              </section>

              <section className={p.card}>
                <h2 className={p.cardTitle}>
                  Semáforo de compañías <InfoTooltip text={`Bandas: ≥ ${cortes.muyConfiable} muy confiable · ≥ ${cortes.confiable} confiable · ≥ ${cortes.aceptable} aceptable con acciones · menos, crítico.`} />
                </h2>
                {totalSemaforo ? (
                  <div className={s.semaforo}>
                    <Dona valores={BANDAS_LISTA.map((b) => d.semaforo[b.clave])} colores={BANDAS_LISTA.map((b) => b.color)} nombres={BANDAS_LISTA.map((b) => b.nombre)} total={totalSemaforo} etiqueta="Compañías" />
                    <ul className={s.leyenda}>
                      {BANDAS_LISTA.map((b) => (
                        <li key={b.clave}>
                          <span style={{ background: b.color }} aria-hidden="true" />
                          {b.nombre}
                          <strong>{d.semaforo[b.clave]}</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className={p.empty}>Sin datos.</p>
                )}
              </section>

              <section className={`${p.card} ${s.lista}`}>
                <div className={s.listaCabeza}>
                  <h2 className={p.cardTitle}>Desempeño por</h2>
                  <Tabs
                    ariaLabel="Desempeño por"
                    tabs={[
                      { key: 'especialidad', label: 'Especialidad' },
                      { key: 'etapa', label: 'Etapa' },
                    ]}
                    value={vista}
                    onChange={setVista}
                  />
                </div>
                <ListaGrupos key={vista} items={grupos[vista]} cortes={cortes} />
              </section>

              {/* Revisión de OpenProject (HU-05): contratos vigentes que todavía no tienen una ES ni una EF finalizada. */}
              <section id="sin-seguimiento" className={`${p.card} ${s.lista}`}>
                <div className={s.listaCabeza}>
                  <h2 className={p.cardTitle}>Contratos vigentes sin seguimiento</h2>
                  <Badge variant="info">{d.alertas.totalSinSeguimiento}</Badge>
                </div>
                {!d.alertas.sinSeguimiento.length ? (
                  <p className={p.empty}>Ninguno.</p>
                ) : (
                  <div className={s.atender} data-lenis-prevent>
                    {d.alertas.sinSeguimiento.slice(0, 50).map((c) => (
                      <div key={c.id} className={s.alertaFila}>
                        <span className={s.alertaTexto}>
                          <strong>
                            <Link to={`/solicitudes/${c.id}`} className={s.grupoEnlace}>
                              {c.numero}
                            </Link>
                          </strong>
                          <span>
                            {c.contratista ? nombrePropio(c.contratista) : 'Sin contratista'} {c.nit ? `· NIT ${nit(c.nit)}` : ''}
                          </span>
                        </span>
                        <Link to={`/evaluaciones/nueva?tipo=ES&solicitudId=${c.id}`} className={s.chipEval}>
                          + ES
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
                {d.alertas.totalSinSeguimiento > 50 && <p className={s.nota}>Y {d.alertas.totalSinSeguimiento - 50} más.</p>}
                <p className={s.nota}>Solicitudes completadas (contrato u orden de servicio) cuyo cronograma no ha terminado y que aún no tienen evaluación de seguimiento ni final.</p>
              </section>
            </div>
            <div className={s.columna}>
              <section id="alertas" className={`${p.card} ${s.lista}`}>
                <div className={s.listaCabeza}>
                  <h2 className={p.cardTitle}>Qué atender</h2>
                  {(() => {
                    const pendientes = atender.filter((a) => !a.atendida).length;
                    return <Badge variant={pendientes ? 'danger' : 'success'}>{atender.length ? `${plural(pendientes, 'pendiente', 'pendientes')}${atender.length > pendientes ? ` · ${atender.length - pendientes} atendida${atender.length - pendientes === 1 ? '' : 's'}` : ''}` : 'Sin alertas'}</Badge>;
                  })()}
                </div>
                {!atender.length ? (
                  <p className={p.empty}>Nada pendiente.</p>
                ) : (
                  <div className={s.atender} data-lenis-prevent>
                    {[...atender.filter((a) => !a.atendida), ...atender.filter((a) => a.atendida)].map((a) => (
                      <div key={a.clave} style={{ display: 'flex', alignItems: 'center', gap: 8, opacity: a.atendida ? 0.6 : 1 }}>
                        <Link to={a.to} className={s.alertaFila} title={a.detalle} style={{ flex: 1, minWidth: 0 }}>
                          <span className={`${s.punto} ${s[`punto_${a.variante}`]}`} aria-hidden="true" />
                          <span className={s.alertaTexto}>
                            <strong>{nombrePropio(a.contratista)}</strong>
                            <span>{a.atendida ? `Atendida por ${a.atendida.por ?? 'alguien'} · ${a.motivo}` : a.motivo}</span>
                          </span>
                          <Badge variant={a.atendida ? 'success' : a.variante}>{a.atendida ? 'Atendida' : a.estado}</Badge>
                        </Link>
                        {puedeMarcar && (
                          <button type="button" className={s.chipEval} onClick={() => marcar(a.clave, !a.atendida)} title={a.atendida ? 'Volver a pendiente' : 'Marcar como atendida'}>
                            {a.atendida ? 'Reabrir' : 'Atendida'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className={`${p.card} ${s.lista}`}>
                <h2 className={p.cardTitle}>Por frente de obra</h2>
                <ListaGrupos items={d.porFrente} cortes={cortes} nombre={(g) => (codigoFrente.get(g.clave) ? `${codigoFrente.get(g.clave)} · ${g.nombre}` : g.nombre)} />
              </section>

              <section className={p.card}>
                <h2 className={p.cardTitle}>
                  Puntaje por norma ISO <InfoTooltip text="Cada criterio del formato está ligado a una norma (9001 calidad, 45001 seguridad, 14001 ambiental). Se califica cada evaluación solo con los criterios de esa norma y se promedia." />
                </h2>
                {d.porNorma.length ? (
                  <div className={s.normas}>
                    {d.porNorma.map((n) => (
                      <div key={n.norma} className={s.norma}>
                        <span className={p.kpiLabel}>{n.norma}</span>
                        <Puntaje valor={n.promedio} banda={n.banda} />
                        <span className={p.barTrack}>
                          <span className={p.barFill} style={{ width: `${((n.promedio ?? 0) / 500) * 100}%`, background: n.banda?.color }} />
                        </span>
                        <span className={p.muted}>
                          {Math.round(((n.promedio ?? 0) / 500) * 100)} % · {n.evaluaciones} evaluaciones
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className={p.empty}>Sin evaluaciones con calificación por criterio (las importadas de PDF o de la base histórica solo traen el total).</p>
                )}
              </section>

              <section className={`${p.card} ${s.lista}`}>
                <div className={s.listaCabeza}>
                  <h2 className={p.cardTitle}>Contratos vigentes sin EI vigente</h2>
                  <Badge variant="info">{d.alertas.totalPendientesEi}</Badge>
                </div>
                {!d.alertas.pendientesEi.length ? (
                  <p className={p.empty}>Ninguno.</p>
                ) : (
                  <div className={s.atender} data-lenis-prevent>
                    {d.alertas.pendientesEi.slice(0, 50).map((c) => (
                      <div key={c.id} className={s.alertaFila}>
                        <span className={s.alertaTexto}>
                          <strong>
                            <Link to={`/solicitudes/${c.id}`} className={s.grupoEnlace}>
                              {c.numero}
                            </Link>
                          </strong>
                          <span>
                            {c.contratista ? nombrePropio(c.contratista) : 'Sin contratista'} {c.nit ? `· NIT ${nit(c.nit)}` : ''} · {c.motivo === 'VENCIDA' ? `EI vencida el ${fechaLarga(c.vence)}` : 'Sin EI'}
                          </span>
                        </span>
                        <Link to={`/evaluaciones/nueva?tipo=EI&terceroId=${c.terceroId}`} className={s.chipEval}>
                          + EI
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
                {d.alertas.totalPendientesEi > 50 && <p className={s.nota}>Y {d.alertas.totalPendientesEi - 50} más.</p>}
                <p className={s.nota}>
                  El contratista no tiene evaluación inicial, o la tiene vencida. La EI vale {d.parametros.vigenciaEi.dias} días; aviso desde {d.parametros.vigenciaEi.avisoDias} días antes.
                </p>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
