// Directorio de terceros (rediseno 2026-12-02, mockup "Terceros", mismo patron de lista que SIGER y Evaluaciones): franja de cifras y
// tarjeta "Directorio" con vistas, buscador, filtro por especialidad, tabla ordenable y paginador. Se conserva lo de siempre: por que
// un tercero SI o NO esta disponible para contratar, SAGRILAFT por vencer/vencido (<=30 dias), cuanto se ha contratado, datos que le
// faltan, sincronizacion manual con SharePoint y exportar a CSV.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, Plus, RefreshCw, Search } from 'lucide-react';
import { listTerceros, sincronizarSharePoint } from '../../api/terceros.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { usuarioTienePermiso } from '../../utils/permisos.js';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { FilasEsqueleto } from '../../components/ui/Estados.jsx';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados, useAvisos } from '../../components/estados/index.js';
import { formatCurrency } from '../../utils/solicitudes.js';
import { descargarCsv } from '../configuracion/usuarioUtils.js';
import { SortHeader } from '../../components/ui/SortHeader.jsx';
import { useSortableTable, ariaSort } from '../../hooks/useSortableTable.js';
import { usePersistentState } from '../../hooks/usePersistentState.js';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import extra from './Terceros.module.css';

const PAGE_SIZE = 20;
const COLUMNAS = 5;

function diasRestantesDe(fecha) {
  if (!fecha) return null;
  return Math.ceil((new Date(fecha).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

const DATO_LABEL = { nit: 'NIT', representanteLegal: 'representante legal', cedulaRepresentante: 'cédula del RL', correoFirma: 'correo de firma', direccionRepresentante: 'dirección', telefonoRepresentante: 'teléfono' };

// Mismas reglas que el selector de contratista de las solicitudes (SolicitudForm.jsx#terceroSeleccionable):
// por que un tercero SI o NO aparece disponible al armar una solicitud. Devuelve la lista de motivos de bloqueo.
function motivosBloqueo(t) {
  const motivos = [];
  if (!t.aprobadoDebidaDiligencia) motivos.push('Debida diligencia pendiente');
  if (!t.confidencialidad) motivos.push('Sin acuerdo de confidencialidad');
  const dias = diasRestantesDe(t.fechaVencimientoSagrilaft);
  if (dias !== null && dias <= 0) motivos.push('SAGRILAFT vencido');
  return motivos;
}

const iniciales = (nombre) =>
  String(nombre ?? '')
    .replace(/S\.?A\.?S\.?|LTDA\.?|S\.?A\.?/gi, '')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const fecha = (f) => new Date(`${String(f).slice(0, 10)}T12:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/ de /g, ' ');

function millones(valor) {
  if (!valor) return '$ 0';
  const m = valor / 1_000_000;
  return m < 1 ? formatCurrency(valor) : `$ ${m.toLocaleString('es-CO', { maximumFractionDigits: 1 })} M`;
}

export function TercerosPage() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const canCreate = usuarioTienePermiso(usuario, 'crear_terceros');
  const verEspecialidades = usuarioTienePermiso(usuario, 'ver_especialidades');

  const [terceros, setTerceros] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [sincronizando, setSincronizando] = useState(false);
  const [error, setError] = useState(null);
  const avisos = useAvisos();
  const [vista, setVista] = usePersistentState('terceros-list:vista', 'todos');
  const [busqueda, setBusqueda] = usePersistentState('terceros-list:busqueda', '');
  const [especialidad, setEspecialidad] = useState('');
  const [pagina, setPagina] = usePersistentState('terceros-list:pagina', 1);

  function cargar() {
    setCargando(true);
    setError(null);
    listTerceros()
      .then((res) => setTerceros(res.data))
      .catch((err) => {
        setTerceros([]);
        setError(err.message);
      })
      .finally(() => setCargando(false));
  }

  useEffect(cargar, []);

  // El backend responde con el contrato estandar: llegar aqui sin excepcion YA es exito.
  async function handleSync() {
    setSincronizando(true);
    try {
      const res = await sincronizarSharePoint();
      avisos.exito(res.data.message);
      cargar();
    } catch (err) {
      avisos.error(err.message);
    } finally {
      setSincronizando(false);
    }
  }

  const VISTAS = useMemo(
    () => [
      { key: 'todos', label: 'Todos', test: () => true },
      { key: 'disponibles', label: 'Disponibles', test: (t) => motivosBloqueo(t).length === 0 },
      { key: 'bloqueados', label: 'No disponibles', test: (t) => motivosBloqueo(t).length > 0 },
      { key: 'renovar', label: 'SAGRILAFT por renovar', test: (t) => { const d = diasRestantesDe(t.fechaVencimientoSagrilaft); return d !== null && d <= 30; } },
      { key: 'contratados', label: 'Con solicitudes', test: (t) => t.totalSolicitudes > 0 },
      { key: 'datos', label: 'Datos por completar', test: (t) => t.totalSolicitudes > 0 && t.datosFaltantes.length > 0 },
    ],
    []
  );
  const conteos = useMemo(() => Object.fromEntries(VISTAS.map((v) => [v.key, terceros.filter(v.test).length])), [VISTAS, terceros]);
  const vistaActual = VISTAS.find((v) => v.key === vista) ?? VISTAS[0];

  const especialidades = useMemo(() => {
    const mapa = new Map();
    terceros.forEach((t) => t.especialidades.forEach((e) => mapa.set(e.id, e.nombre)));
    return [...mapa].sort((a, b) => a[1].localeCompare(b[1]));
  }, [terceros]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return terceros.filter((t) => {
      if (!vistaActual.test(t)) return false;
      if (especialidad && !t.especialidades.some((e) => String(e.id) === especialidad)) return false;
      if (!q) return true;
      return t.razonSocial.toLowerCase().includes(q) || (t.nit ?? '').toLowerCase().includes(q) || t.especialidades.some((e) => e.nombre.toLowerCase().includes(q));
    });
  }, [terceros, vistaActual, busqueda, especialidad]);

  const valueGetters = useMemo(
    () => ({
      razonSocial: (t) => t.razonSocial,
      disponible: (t) => motivosBloqueo(t).length,
      vctoSagrilaft: (t) => (t.fechaVencimientoSagrilaft ? new Date(t.fechaVencimientoSagrilaft).getTime() : null),
      contratado: (t) => t.valorContratado,
    }),
    []
  );
  const { sortedRows, sort, toggleSort } = useSortableTable(filtrados, valueGetters);

  const totalPaginas = Math.max(1, Math.ceil(sortedRows.length / PAGE_SIZE));
  const paginaActual = Math.min(pagina, totalPaginas);
  const paginados = sortedRows.slice((paginaActual - 1) * PAGE_SIZE, paginaActual * PAGE_SIZE);
  const hayFiltros = Boolean(busqueda || especialidad);

  function exportar() {
    descargarCsv('terceros.csv', [
      ['Razón social', 'NIT', 'Disponible para contratar', 'Motivos', 'Vcto. SAGRILAFT', 'Solicitudes', 'Valor contratado', 'Datos faltantes', 'Especialidades'],
      ...sortedRows.map((t) => [
        t.razonSocial,
        t.nit ?? '',
        motivosBloqueo(t).length === 0 ? 'Sí' : 'No',
        motivosBloqueo(t).join('; '),
        t.fechaVencimientoSagrilaft ? new Date(t.fechaVencimientoSagrilaft).toLocaleDateString('es-CO') : '',
        t.totalSolicitudes,
        t.valorContratado,
        t.datosFaltantes.map((d) => DATO_LABEL[d]).join('; '),
        t.especialidades.map((e) => e.nombre).join('; '),
      ]),
    ]);
  }

  function limpiar() {
    setBusqueda('');
    setEspecialidad('');
    setPagina(1);
  }

  const diasDe = (t) => diasRestantesDe(t.fechaVencimientoSagrilaft);
  const vencidos = terceros.filter((t) => diasDe(t) !== null && diasDe(t) <= 0).length;
  const porVencer = terceros.filter((t) => diasDe(t) !== null && diasDe(t) > 0 && diasDe(t) <= 30).length;
  const elegir = (k) => {
    setVista(k);
    setPagina(1);
  };

  return (
    <div className={p.page}>
      <div className={p.header}>
        <div className={p.headerText}>
          <h1 className={p.title}>Terceros</h1>
          <p className={p.subtitle}>Contratistas y proveedores. Solo los disponibles se pueden elegir en una solicitud.</p>
        </div>
        <div className={p.actions}>
          <Button type="button" variant="secondary" onClick={handleSync} disabled={sincronizando}>
            <RefreshCw size={16} aria-hidden="true" /> {sincronizando ? 'Sincronizando…' : 'Sincronizar SharePoint'}
          </Button>
          <Button type="button" variant="secondary" onClick={exportar} disabled={sortedRows.length === 0}>
            <Download size={16} aria-hidden="true" /> Exportar CSV
          </Button>
          {canCreate && (
            <Button type="button" variant="secondary" onClick={() => navigate('/terceros/nuevo')}>
              <Plus size={16} aria-hidden="true" /> Nuevo tercero
            </Button>
          )}
        </div>
      </div>

      <section className={p.kpis} aria-label="Resumen">
        <div className={p.kpi}>
          <span className={p.kpiLabel}>Terceros</span>
          <span className={r.cifra}>{cargando ? '—' : terceros.length}</span>
          <span className={r.kpiNota}>{conteos.contratados ?? 0} con solicitudes</span>
        </div>
        <div className={p.kpi}>
          <span className={p.kpiLabel}>Disponibles para contratar</span>
          <span className={`${r.cifra} ${r.cifraChica}`} style={{ color: 'var(--color-success-ink)' }}>
            {cargando ? '—' : conteos.disponibles}
          </span>
          <span className={r.kpiNota}>{conteos.bloqueados ?? 0} no disponibles</span>
        </div>
        <div className={p.kpi}>
          <span className={p.kpiLabel}>SAGRILAFT vencido</span>
          <span className={`${r.cifra} ${r.cifraChica}`} style={vencidos > 0 ? { color: 'var(--color-danger-ink)' } : undefined}>
            {cargando ? '—' : vencidos}
          </span>
          <span className={r.kpiNota} style={porVencer > 0 ? { color: 'var(--color-warning-ink)', fontWeight: 600 } : undefined}>
            {porVencer > 0 ? `${porVencer} vencen en 30 días` : 'ninguno vence en 30 días'}
          </span>
        </div>
        <div className={p.kpi}>
          <span className={p.kpiLabel}>Datos por completar</span>
          <span className={`${r.cifra} ${r.cifraChica}`}>{cargando ? '—' : conteos.datos}</span>
          <span className={r.kpiNota}>con solicitudes</span>
        </div>
      </section>

      <section className={p.lista}>
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>Directorio</h2>
          <Tabs ariaLabel="Vistas del directorio" value={vistaActual.key} onChange={elegir} tabs={VISTAS.map((v) => ({ key: v.key, label: v.label, badge: cargando ? null : conteos[v.key] }))} />
        </div>

        <div className={r.herramientas}>
          <label className={r.buscador}>
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="Buscar terceros"
              placeholder="Razón social, NIT o especialidad"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                setPagina(1);
              }}
            />
          </label>
          <select
            className={r.selector}
            aria-label="Especialidad"
            value={especialidad}
            onChange={(e) => {
              setEspecialidad(e.target.value);
              setPagina(1);
            }}
          >
            <option value="">Especialidad: Todas</option>
            {especialidades.map(([id, nombre]) => (
              <option key={id} value={id}>
                Especialidad: {nombre}
              </option>
            ))}
          </select>
          {verEspecialidades && (
            <Link to="/terceros/especialidades" className={extra.enlace}>
              Administrar especialidades
            </Link>
          )}
          {hayFiltros && (
            <button type="button" className={r.limpiar} onClick={limpiar}>
              Limpiar filtros
            </button>
          )}
        </div>

        <div className={p.tableWrap} data-lenis-prevent aria-busy={cargando}>
          <table className={p.table}>
            <thead>
              <tr>
                <th aria-sort={ariaSort(sort, 'razonSocial')}><SortHeader label="Tercero" sortKey="razonSocial" sort={sort} onSort={toggleSort} /></th>
                <th>Especialidades</th>
                <th aria-sort={ariaSort(sort, 'disponible')}><SortHeader label="Para contratar" sortKey="disponible" sort={sort} onSort={toggleSort} /></th>
                <th aria-sort={ariaSort(sort, 'vctoSagrilaft')}><SortHeader label="SAGRILAFT" sortKey="vctoSagrilaft" sort={sort} onSort={toggleSort} /></th>
                <th className={p.num} aria-sort={ariaSort(sort, 'contratado')}><SortHeader label="Contratado" sortKey="contratado" sort={sort} onSort={toggleSort} align="right" /></th>
              </tr>
            </thead>
            <tbody>
              {cargando && <FilasEsqueleto columnas={COLUMNAS} />}
              {!cargando && error && (
                <FilaEstado columnas={COLUMNAS}>
                  <ErrorCarga titulo="No se pudo cargar la lista de terceros." mensaje={error} onReintentar={cargar} />
                </FilaEstado>
              )}
              {!cargando && !error && paginados.length === 0 && (
                <FilaEstado columnas={COLUMNAS}>
                  {terceros.length === 0 ? (
                    <VacioSinDatos titulo="Todavía no hay terceros" texto="Cuando crees uno, aparecerá aquí." accion={canCreate ? { texto: 'Nuevo tercero', to: '/terceros/nuevo' } : null} />
                  ) : hayFiltros ? (
                    <VacioSinResultados titulo="Ningún tercero coincide con estos filtros" onLimpiar={limpiar} />
                  ) : (
                    <VacioSinResultados titulo="Ningún tercero en esta vista" texto="Mira las demás pestañas o la de todos." />
                  )}
                </FilaEstado>
              )}
              {!cargando &&
                paginados.map((t) => {
                  const dias = diasRestantesDe(t.fechaVencimientoSagrilaft);
                  const motivos = motivosBloqueo(t);
                  const faltan = t.datosFaltantes.length;
                  return (
                    <tr key={t.id} className={p.rowLink} onClick={() => navigate(`/terceros/${t.id}`)}>
                      <td>
                        <div className={p.celda}>
                          <span className={p.avatar} aria-hidden="true">
                            {iniciales(t.razonSocial) || '—'}
                          </span>
                          <span className={p.celdaTexto}>
                            <Link to={`/terceros/${t.id}`} className={r.nombre} onClick={(e) => e.stopPropagation()}>
                              {t.razonSocial}
                            </Link>
                            <span className={r.secundario}>{t.nit ? `NIT ${t.nit}` : 'NIT sin registrar'}</span>
                          </span>
                        </div>
                      </td>
                      <td>
                        {t.especialidades.length > 0 ? (
                          <span className={extra.miniChips}>
                            {t.especialidades.slice(0, 2).map((e) => (
                              <span key={e.id} className={extra.miniChip}>
                                {e.nombre}
                              </span>
                            ))}
                            {t.especialidades.length > 2 && <span className={extra.miniChip}>+{t.especialidades.length - 2}</span>}
                          </span>
                        ) : (
                          <span className={r.secundario}>—</span>
                        )}
                      </td>
                      <td>
                        <span className={p.dosLineas}>
                          <span>
                            <Badge variant={motivos.length === 0 ? 'success' : 'danger'}>
                              {motivos.length === 0 ? 'Disponible' : 'No disponible'}
                            </Badge>
                          </span>
                          {(motivos.length > 0 || faltan > 0) && (
                            <span title={faltan > 0 ? `Faltan: ${t.datosFaltantes.map((d) => DATO_LABEL[d]).join(', ')}` : undefined}>
                              {motivos.length > 0 ? motivos.join(' · ') : `faltan ${plural(faltan, 'dato', 'datos')} para la orden`}
                            </span>
                          )}
                        </span>
                      </td>
                      <td className={p.nowrap}>
                        {t.fechaVencimientoSagrilaft ? (
                          <span className={p.dosLineas}>
                            <span>{fecha(t.fechaVencimientoSagrilaft)}</span>
                            <span style={dias <= 30 ? { color: `var(--color-${dias <= 0 ? 'danger' : 'warning'}-ink)`, fontWeight: 600 } : undefined}>
                              {dias <= 0 ? `vencido hace ${plural(-dias, 'día', 'días')}` : dias <= 30 ? `vence en ${plural(dias, 'día', 'días')}` : `${dias} días restantes`}
                            </span>
                          </span>
                        ) : (
                          <span className={r.secundario}>Sin fecha</span>
                        )}
                      </td>
                      <td className={p.num}>
                        <span className={p.dosLineas}>
                          <span className={p.strong}>{t.totalSolicitudes > 0 ? millones(t.valorContratado) : '—'}</span>
                          <span>
                            {t.totalSolicitudes > 0 ? `${plural(t.totalSolicitudes, 'solicitud', 'solicitudes')}${t.ultimaSolicitud ? ` · la última ${fecha(t.ultimaSolicitud)}` : ''}` : 'sin solicitudes'}
                          </span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        {!cargando && (
          <div className={p.listaPie}>
            <span>
              Mostrando {paginados.length} de {plural(sortedRows.length, 'tercero', 'terceros')}
            </span>
            {totalPaginas > 1 && (
              <span className={r.paginas}>
                <button type="button" disabled={paginaActual <= 1} onClick={() => setPagina(paginaActual - 1)}>
                  ‹ Anterior
                </button>
                Página {paginaActual} de {totalPaginas}
                <button type="button" disabled={paginaActual >= totalPaginas} onClick={() => setPagina(paginaActual + 1)}>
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
