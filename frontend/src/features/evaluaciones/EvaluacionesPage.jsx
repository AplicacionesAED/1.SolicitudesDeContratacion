// Evaluaciones registradas (una fila por evaluacion), con filtros, orden por columna y paginacion. Filtros y orden viven en la URL.
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { InfoTooltip } from '../../components/ui/InfoTooltip.jsx';
import { BarChart3, FilePlus2, Search, SlidersHorizontal, Table2, Upload } from 'lucide-react';
import { evaluacionesApi } from '../../api/evaluaciones.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { useCarga, useRetardo } from './comunes/hooks.js';
import { useParametros } from './comunes/hooks.js';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Select, TextInput } from '../../components/ui/Field.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { FilasEsqueleto } from '../../components/ui/Estados.jsx';
import { ErrorCarga, VacioSinDatos, VacioSinResultados } from '../../components/estados/index.js';
import { TipoChip } from './comunes/dominio.jsx';
import { EspecialidadSelect, FrenteSelect, ProyectoSelect } from './comunes/selectores.jsx';
import { useOpciones } from './comunes/hooks.js';
import { Th, Una, useOrden } from './comunes/tabla.jsx';
import { BANDAS_LISTA, fechaCorta, haceTiempo, nit, nombrePropio, ORIGENES, puntaje } from './comunes/formato.js';
import { bandaDe } from './comunes/puntaje.js';
import { usuarioTienePermiso } from '../../utils/permisos.js';
import p from '../../components/ui/Pagina.module.css';
import l from './ListaEvaluaciones.module.css';

const FILTROS = ['q', 'tipo', 'estado', 'banda', 'proyectoId', 'frenteId', 'especialidadId', 'origen', 'desde', 'hasta', 'page'];
const SENTIDO_NATURAL = { fecha: 'desc', puntaje: 'desc' };
const POR_PAGINA = 25;
const SEGMENTOS = [
  ['', 'Todas'],
  ['EI', 'Iniciales'],
  ['ES', 'Seguimiento'],
  ['EF', 'Finales'],
];
const ORDENES = { fecha: 'Fecha', puntaje: 'Puntaje', contratista: 'Contratista', consecutivo: 'Consecutivo', solicitud: 'Solicitud', tipo: 'Tipo', estado: 'Estado' };
// Nombre corto de la banda para la píldora ("Crítico / no conforme" -> "Crítico", "Aceptable con acciones" -> "Aceptable").
const BANDA_CORTA = { MUY_CONFIABLE: 'Muy confiable', CONFIABLE: 'Confiable', ACEPTABLE: 'Aceptable', CRITICO: 'Crítico' };

// Franja de cifras: no hay endpoint de resumen, asi que se arma con el listado (todas las finalizadas, en paginas de 200, y el total
// de borradores visibles para el usuario). No depende de los filtros de la tabla.
async function pedirResumen() {
  const pagina = (page) => evaluacionesApi.listar({ estado: 'FINALIZADA', pageSize: 200, page, orden: 'fecha', dir: 'desc' });
  const primera = await pagina(1);
  const paginas = Math.ceil(primera.data.total / 200);
  const resto = paginas > 1 ? await Promise.all(Array.from({ length: paginas - 1 }, (_, i) => pagina(i + 2))) : [];
  const borradores = await evaluacionesApi.listar({ estado: 'BORRADOR', pageSize: 1, orden: 'fecha', dir: 'desc' });
  return { data: { finalizadas: [primera, ...resto].flatMap((r) => r.data.items), borradores: borradores.data } };
}

function Resumen({ datos, bandas }) {
  const fin = datos?.finalizadas ?? [];
  const porTipo = (t) => fin.filter((e) => e.tipo === t).length;
  const conPuntaje = fin.filter((e) => e.puntaje !== null && e.puntaje !== undefined);
  const promedio = conPuntaje.length ? conPuntaje.reduce((s, e) => s + Number(e.puntaje), 0) / conPuntaje.length : null;
  const bandaPromedio = promedio === null ? null : bandaDe(promedio, bandas ?? undefined);
  const criticas = fin.filter((e) => e.banda?.clave === 'CRITICO');
  const quienes = [...new Set(criticas.map((e) => nombrePropio(e.tercero?.razonSocial ?? e.contratista)))];
  const borr = datos?.borradores;
  const ultimoBorr = borr?.items?.[0];
  const cargando = !datos;
  return (
    <section className={`${p.kpis} ${l.kpisConTooltip}`} aria-label="Resumen">
      <div className={p.kpi}>
        <span className={p.kpiLabel}>Finalizadas</span>
        <span className={l.cifra}>{cargando ? '—' : fin.length}</span>
        <span className={l.kpiNota}>{cargando ? ' ' : `EI ${porTipo('EI')} · ES ${porTipo('ES')} · EF ${porTipo('EF')}`}</span>
      </div>
      <div className={p.kpi}>
        <span className={p.kpiLabel}>
          Promedio de evaluaciones <InfoTooltip text="Promedio simple de todas las evaluaciones finalizadas. El tablero muestra el promedio por compañía, que se calcula distinto." />
        </span>
        <span className={`${l.cifra} ${l.cifraChica}`}>{puntaje(promedio)}</span>
        <span className={l.kpiNota}>de 500{bandaPromedio ? ` · ${BANDA_CORTA[bandaPromedio.clave]}` : ''}</span>
      </div>
      <div className={p.kpi}>
        <span className={p.kpiLabel}>Críticas</span>
        <span className={l.cifraPildora}>
          <span className={`${l.pildora} ${criticas.length ? l.CRITICO : l.MUY_CONFIABLE}`}>
            {cargando ? '—' : criticas.length ? `${criticas.length} ${criticas.length === 1 ? 'evaluación' : 'evaluaciones'}` : 'Ninguna'}
          </span>
        </span>
        <span className={l.kpiNota} title={quienes.join(', ')}>
          {cargando ? ' ' : quienes.length ? `${quienes.slice(0, 2).join(', ')}${quienes.length > 2 ? ` y ${quienes.length - 2} más` : ''}` : 'Sin evaluaciones críticas'}
        </span>
      </div>
      <div className={p.kpi}>
        <span className={p.kpiLabel}>Borradores</span>
        <span className={`${l.cifra} ${l.cifraChica}`}>{cargando ? '—' : borr.total}</span>
        <span className={l.kpiNota}>
          {cargando
            ? ' '
            : !ultimoBorr
              ? 'Ninguno pendiente'
              : `${borr.total > 1 ? 'El más reciente: ' : ''}${ultimoBorr.solicitud?.consecutivo ?? nombrePropio(ultimoBorr.contratista)} · sin terminar`}
        </span>
      </div>
    </section>
  );
}

export default function EvaluacionesPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const opciones = useOpciones();
  const prm = useParametros();
  const orden = useOrden(params, setParams, { orden: 'fecha', dir: 'desc' }, SENTIDO_NATURAL);
  const f = Object.fromEntries(FILTROS.map((k) => [k, params.get(k) ?? '']));
  const q = useRetardo(f.q);
  const page = Number(f.page) || 1;
  const { data, cargando, error, recargar } = useCarga(
    () => evaluacionesApi.listar({ ...f, q, orden: orden.orden, dir: orden.dir, page, pageSize: POR_PAGINA }),
    [q, f.tipo, f.estado, f.banda, f.proyectoId, f.frenteId, f.especialidadId, f.origen, f.desde, f.hasta, orden.orden, orden.dir, page]
  );
  // Conteo de cada segmento con los demas filtros aplicados (sin el de tipo).
  const { data: conteos } = useCarga(
    () =>
      Promise.all(['EI', 'ES', 'EF'].map((tipo) => evaluacionesApi.listar({ ...f, q, tipo, page: 1, pageSize: 1 }))).then((r) => ({
        data: { EI: r[0].data.total, ES: r[1].data.total, EF: r[2].data.total },
      })),
    [q, f.estado, f.banda, f.proyectoId, f.frenteId, f.especialidadId, f.origen, f.desde, f.hasta]
  );
  const { data: resumen } = useCarga(pedirResumen, []);

  const poner = (campo, valor) => {
    const n = new URLSearchParams(params);
    if (valor === '' || valor === null || valor === undefined) n.delete(campo);
    else n.set(campo, valor);
    if (campo !== 'page') n.delete('page');
    setParams(n, { replace: true });
  };
  const activosMas = ['banda', 'proyectoId', 'frenteId', 'especialidadId', 'origen', 'desde', 'hasta'].filter((k) => f[k]).length;
  const [masAbierto, setMasAbierto] = useState(activosMas > 0);
  const total = data?.total ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const conteo = (tipo) => (conteos ? (tipo ? conteos[tipo] : conteos.EI + conteos.ES + conteos.EF) : null);

  return (
    <div className={p.page}>
      <div className={p.header}>
        <div className={p.headerText}>
          <h1 className={p.title}>Evaluaciones</h1>
          <p className={p.subtitle}>Todo lo que se ha evaluado: iniciales, de seguimiento y finales. Los borradores solo los ve quien los creó.</p>
        </div>
        {/* En Contratación el menú lateral tiene una sola entrada "Evaluaciones": el cuadro, el tablero y la importación se abren desde aquí. */}
        <div className={p.actions}>
          <Button variant="secondary" onClick={() => navigate('/evaluaciones/cuadro')}>
            <Table2 size={16} aria-hidden="true" /> Cuadro maestro
          </Button>
          <Button variant="secondary" onClick={() => navigate('/evaluaciones/tablero')}>
            <BarChart3 size={16} aria-hidden="true" /> Tablero
          </Button>
          {usuarioTienePermiso(usuario, 'importar_evaluaciones') && (
            <Button variant="secondary" onClick={() => navigate('/evaluaciones/importar')}>
              <Upload size={16} aria-hidden="true" /> Importar
            </Button>
          )}
          {usuarioTienePermiso(usuario, 'registrar_evaluaciones') && (
            <Button onClick={() => navigate('/evaluaciones/nueva')}>
              <FilePlus2 size={16} aria-hidden="true" /> Nueva evaluación
            </Button>
          )}
        </div>
      </div>

      <Resumen datos={resumen} bandas={prm?.bandas} />

      <section className={p.lista}>
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>Registro</h2>
          <Tabs
            ariaLabel="Filtrar por tipo"
            value={f.tipo || 'todas'}
            onChange={(k) => poner('tipo', k === 'todas' ? '' : k)}
            tabs={SEGMENTOS.map(([k, label]) => ({ key: k || 'todas', label, badge: conteo(k) }))}
          />
        </div>

        <div className={l.herramientas}>
          <label className={l.buscador}>
            <Search size={16} aria-hidden="true" />
            <input type="search" aria-label="Buscar" placeholder="Contratista, NIT, consecutivo o solicitud" value={f.q} onChange={(e) => poner('q', e.target.value)} />
          </label>
          <select className={l.selector} aria-label="Estado" value={f.estado} onChange={(e) => poner('estado', e.target.value)}>
            <option value="">Finalizadas y borradores</option>
            <option value="FINALIZADA">Finalizadas</option>
            <option value="BORRADOR">Borradores</option>
            <option value="ANULADA">Anuladas</option>
          </select>
          <button type="button" className={l.boton} aria-expanded={masAbierto} onClick={() => setMasAbierto((v) => !v)}>
            <SlidersHorizontal size={15} aria-hidden="true" /> Más filtros{activosMas > 0 && <span className={l.contador}>{activosMas}</span>}
          </button>
          {params.toString() ? (
            <button type="button" className={l.limpiar} onClick={() => setParams({}, { replace: true })}>
              Limpiar filtros
            </button>
          ) : null}
        </div>

        {masAbierto && (
          <div className={l.masFiltros}>
            <Field label="Semáforo">
              {(a) => (
                <Select {...a} value={f.banda} onChange={(e) => poner('banda', e.target.value)}>
                  <option value="">Todos</option>
                  {BANDAS_LISTA.map((b) => (
                    <option key={b.clave} value={b.clave}>
                      {b.nombre}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Proyecto">{(a) => <ProyectoSelect {...a} proyectos={opciones.proyectos} value={Number(f.proyectoId) || null} onChange={(v) => poner('proyectoId', v)} />}</Field>
            <Field label="Frente">{(a) => <FrenteSelect {...a} frentes={opciones.frentes} value={Number(f.frenteId) || null} onChange={(v) => poner('frenteId', v)} vacio="Todos" />}</Field>
            <Field label="Especialidad">{(a) => <EspecialidadSelect {...a} especialidades={opciones.especialidades} value={Number(f.especialidadId) || null} onChange={(v) => poner('especialidadId', v)} vacio="Todas" />}</Field>
            <Field label="Origen">
              {(a) => (
                <Select {...a} value={f.origen} onChange={(e) => poner('origen', e.target.value)}>
                  <option value="">Todos</option>
                  {Object.entries(ORIGENES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Desde">{(a) => <TextInput {...a} type="date" value={f.desde} onChange={(e) => poner('desde', e.target.value)} />}</Field>
            <Field label="Hasta">{(a) => <TextInput {...a} type="date" value={f.hasta} onChange={(e) => poner('hasta', e.target.value)} />}</Field>
            {/* Orden por columnas que no tienen encabezado propio en la tabla (consecutivo, solicitud, tipo, estado). */}
            <Field label="Ordenar por">
              {(a) => (
                <Select
                  {...a}
                  value={`${orden.orden}:${orden.dir}`}
                  onChange={(e) => {
                    const [col, dir] = e.target.value.split(':');
                    const n = new URLSearchParams(params);
                    n.set('orden', col);
                    n.set('dir', dir);
                    n.delete('page');
                    setParams(n, { replace: true });
                  }}
                >
                  {Object.entries(ORDENES).flatMap(([k, v]) => [
                    <option key={`${k}:asc`} value={`${k}:asc`}>
                      {v} ↑
                    </option>,
                    <option key={`${k}:desc`} value={`${k}:desc`}>
                      {v} ↓
                    </option>,
                  ])}
                </Select>
              )}
            </Field>
          </div>
        )}

        <div className={p.tableWrap} data-lenis-prevent>
          <table className={p.table}>
            <thead>
              <tr>
                <Th col="contratista" orden={orden}>
                  Evaluación
                </Th>
                <th>Frente</th>
                <Th col="fecha" orden={orden} style={{ width: 150 }}>
                  Fecha
                </Th>
                <Th col="puntaje" orden={orden} style={{ width: 170 }}>
                  Puntaje
                </Th>
                <th style={{ width: 140 }}>Resultado</th>
              </tr>
            </thead>
            <tbody>
              {cargando && !data && <FilasEsqueleto columnas={5} />}
              {(data?.items ?? []).map((e) => {
                const borrador = e.estado === 'BORRADOR';
                const nombre = nombrePropio(e.contratista);
                const resultado =
                  e.estado === 'ANULADA' ? ['ANULADA', 'Anulada'] : borrador ? ['BORRADOR', 'Borrador'] : e.banda ? [e.banda.clave, BANDA_CORTA[e.banda.clave] ?? e.banda.nombre] : null;
                return (
                  <tr key={e.id} className={p.rowLink} onClick={() => navigate(`/evaluaciones/${e.id}`)}>
                    <td>
                      <div className={p.celda}>
                        <TipoChip tipo={e.tipo} />
                        <span className={p.celdaTexto}>
                          <Link to={`/evaluaciones/${e.id}`} className={l.nombre} title={`${nombre} · NIT ${nit(e.nit)}`} onClick={(ev) => ev.stopPropagation()}>
                            {nombre}
                          </Link>
                          <span className={l.secundario}>
                            {e.consecutivo ?? 'Borrador'} · {e.solicitud?.consecutivo ?? 'sin solicitud'}
                            {e.origen !== 'FORMULARIO' && ` · ${ORIGENES[e.origen]}`}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td className={l.frente}>
                      <Una ancho={220}>{e.frente ? [e.frente.codigo, e.frente.nombre].filter(Boolean).join(' · ') : e.frenteTexto ?? '—'}</Una>
                    </td>
                    <td className={p.nowrap}>
                      <span className={p.dosLineas}>
                        <span>{haceTiempo(e.fecha)}</span>
                        <span>{fechaCorta(e.fecha)}</span>
                      </span>
                    </td>
                    <td>
                      <span className={l.puntaje}>{borrador ? '—' : puntaje(e.puntaje)}</span>
                      <span className={p.barra} aria-hidden="true">
                        <span style={{ '--pct': `${borrador || e.puntaje === null ? 0 : Math.min(100, (Number(e.puntaje) / 500) * 100)}%`, '--color': e.banda?.color }} />
                      </span>
                    </td>
                    <td>{resultado ? <span className={`${l.pildora} ${l[resultado[0]] ?? ''}`} title={e.banda?.nombre}>{resultado[1]}</span> : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!cargando && error && <ErrorCarga titulo="No se pudo cargar la lista de evaluaciones." mensaje={error.message} onReintentar={recargar} />}
          {!cargando && !error && !data?.items?.length &&
            (FILTROS.some((k) => k !== 'page' && f[k]) ? (
              <VacioSinResultados titulo="Ninguna evaluación coincide con estos filtros" onLimpiar={() => setParams({}, { replace: true })} />
            ) : (
              <VacioSinDatos titulo="Todavía no hay evaluaciones" texto="Cuando crees una, aparecerá aquí." accion={usuarioTienePermiso(usuario, 'registrar_evaluaciones') ? { texto: 'Nueva evaluación', to: '/evaluaciones/nueva' } : null} />
            ))}
        </div>
        {data && (
          <div className={p.listaPie}>
            <span>
              Mostrando {data.items.length} de {total} {total === 1 ? 'evaluación' : 'evaluaciones'}
            </span>
            {paginas > 1 && (
              <span className={l.paginas}>
                <button type="button" disabled={page <= 1} onClick={() => poner('page', page - 1)}>
                  ‹ Anterior
                </button>
                Página {page} de {paginas}
                <button type="button" disabled={page >= paginas} onClick={() => poner('page', page + 1)}>
                  Siguiente ›
                </button>
              </span>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
