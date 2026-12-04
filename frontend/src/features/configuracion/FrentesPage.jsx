// Frentes con el diseno del HRMS y Cartera (migracion de diseno 2026-10-09): filtros (busqueda y proyecto), tabla clickeable y un
// formulario para crear. Usuarios asignados y aprobadores viven en FrenteDetallePage.jsx.
// Rediseno 2026-12-02 (mockup "Configuración"): una sola tarjeta con titulo, ayuda y "Nuevo frente" (abre la fila para crear),
// buscador, filtro por proyecto, la tabla con "Aprobadores" por fila y el pie con el paginador.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { listFrentes, createFrente } from '../../api/frentes.js';
import { listProyectos } from '../../api/proyectos.js';
import { Button } from '../../components/ui/Button.jsx';
import { SortHeader } from '../../components/ui/SortHeader.jsx';
import { FilasEsqueleto } from '../../components/ui/Estados.jsx';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados } from '../../components/estados/index.js';
import { useSortableTable, ariaSort } from '../../hooks/useSortableTable.js';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import a from './AccesosLayout.module.css';

const PAGE_SIZE = 20;
const COLUMNAS = 6;

export function FrentesPage() {
  const navigate = useNavigate();
  const [frentes, setFrentes] = useState([]);
  const [proyectos, setProyectos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [errorCarga, setErrorCarga] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [filtroProyecto, setFiltroProyecto] = useState('');
  const [page, setPage] = useState(1);
  const [creando, setCreando] = useState(false);
  const [nuevo, setNuevo] = useState({ nombre: '', proyecto_id: '', etapa: '' });

  function cargar() {
    setCargando(true);
    setErrorCarga(null);
    listFrentes()
      .then((res) => setFrentes(res.data))
      .catch((err) => {
        setFrentes([]);
        setErrorCarga(err.message);
      })
      .finally(() => setCargando(false));
  }

  useEffect(() => {
    cargar();
    listProyectos().then((res) => setProyectos(res.data)).catch(() => {});
  }, []);

  async function handleCrear(e) {
    e.preventDefault();
    setError(null);
    try {
      await createFrente({ nombre: nuevo.nombre, proyecto_id: Number(nuevo.proyecto_id), etapa: nuevo.etapa ? Number(nuevo.etapa) : null });
      setNuevo({ nombre: '', proyecto_id: '', etapa: '' });
      setCreando(false);
      cargar();
    } catch (err) {
      setError(err.message);
    }
  }

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return frentes.filter((f) => (!q || f.nombre.toLowerCase().includes(q) || (f.codigo ?? '').toLowerCase().includes(q)) && (!filtroProyecto || String(f.proyecto_id) === filtroProyecto));
  }, [frentes, busqueda, filtroProyecto]);

  const valueGetters = useMemo(
    () => ({
      nombre: (f) => f.nombre,
      codigo: (f) => f.codigo ?? '',
      proyecto: (f) => f.proyecto?.nombre ?? '',
      etapa: (f) => (f.etapa == null ? null : Number(f.etapa)),
      personas: (f) => f.usuarioIds?.length ?? 0,
    }),
    []
  );
  const { sortedRows, sort, toggleSort } = useSortableTable(filtrados, valueGetters);
  const pagina = sortedRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const paginas = Math.max(1, Math.ceil(sortedRows.length / PAGE_SIZE));

  const hayFiltros = busqueda !== '' || filtroProyecto !== '';
  const limpiar = () => {
    setBusqueda('');
    setFiltroProyecto('');
    setPage(1);
  };
  const sinPersonas = frentes.filter((f) => (f.usuarioIds?.length ?? 0) === 0).length;

  return (
    <section className={p.lista} aria-label="Frentes y aprobadores">
      <div className={p.listaCabeza}>
        <div className={`${p.headerText} ${a.cabeceraTexto}`}>
          <h2 className={a.seccionTitulo}>Frentes y aprobadores</h2>
          <span className={a.seccionAyuda}>Por frente y categoría: quién aprueba cada paso. Controles, Contratos y Compras actúan en todos los frentes.</span>
        </div>
        {!creando && (
          <Button variant="primary" onClick={() => setCreando(true)}>
            <Plus size={16} aria-hidden="true" /> Nuevo frente
          </Button>
        )}
      </div>

      {creando && (
        <form className={a.filaCrear} onSubmit={handleCrear}>
          <input type="text" className={a.campo} aria-label="Nombre del frente" placeholder="Nombre, ej.: KALIZA 1" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} required />
          <select className={`${r.selector} ${a.campoCorto}`} aria-label="Proyecto" value={nuevo.proyecto_id} onChange={(e) => setNuevo({ ...nuevo, proyecto_id: e.target.value })} required>
            <option value="">Proyecto…</option>
            {proyectos.map((pr) => (
              <option key={pr.id} value={pr.id}>
                {pr.nombre}
              </option>
            ))}
          </select>
          <input type="number" className={`${a.campo} ${a.campoCorto}`} aria-label="Etapa" placeholder="Etapa, ej.: 1" value={nuevo.etapa} onChange={(e) => setNuevo({ ...nuevo, etapa: e.target.value })} />
          <Button type="submit" variant="primary" disabled={!nuevo.nombre.trim() || !nuevo.proyecto_id}>
            Crear frente
          </Button>
          <Button type="button" variant="secondary" onClick={() => setCreando(false)}>
            Cancelar
          </Button>
          <span className={a.seccionAyuda}>Después de crearlo, ábrelo para asignar personas y aprobadores.</span>
        </form>
      )}

      <div className={r.herramientas}>
        <label className={r.buscador}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder="Buscar frente…"
            value={busqueda}
            onChange={(e) => {
              setBusqueda(e.target.value);
              setPage(1);
            }}
            aria-label="Buscar frentes"
          />
        </label>
        <select
          className={r.selector}
          aria-label="Proyecto"
          value={filtroProyecto}
          onChange={(e) => {
            setFiltroProyecto(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Proyecto: Todos</option>
          {proyectos.map((pr) => (
            <option key={pr.id} value={pr.id}>
              Proyecto: {pr.nombre}
            </option>
          ))}
        </select>
        {hayFiltros && (
          <button type="button" className={r.limpiar} onClick={limpiar}>
            Limpiar filtros
          </button>
        )}
      </div>

      {error && (
        <p className={`${p.error} ${a.avisoEnTarjeta}`} role="alert">
          {error}
        </p>
      )}

      <div className={p.tableWrap} data-lenis-prevent aria-busy={cargando}>
        <table className={p.table}>
          <thead>
            <tr>
              <th aria-sort={ariaSort(sort, 'nombre')}>
                <SortHeader label="Frente" sortKey="nombre" sort={sort} onSort={toggleSort} />
              </th>
              <th aria-sort={ariaSort(sort, 'codigo')}>
                <SortHeader label="Código de obra" sortKey="codigo" sort={sort} onSort={toggleSort} />
              </th>
              <th aria-sort={ariaSort(sort, 'proyecto')}>
                <SortHeader label="Proyecto" sortKey="proyecto" sort={sort} onSort={toggleSort} />
              </th>
              <th aria-sort={ariaSort(sort, 'etapa')}>
                <SortHeader label="Etapa" sortKey="etapa" sort={sort} onSort={toggleSort} />
              </th>
              <th aria-sort={ariaSort(sort, 'personas')}>
                <SortHeader label="Personas" sortKey="personas" sort={sort} onSort={toggleSort} />
              </th>
              <th>
                <span className={a.soloLector}>Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {cargando && <FilasEsqueleto columnas={COLUMNAS} />}
            {!cargando && errorCarga && (
              <FilaEstado columnas={COLUMNAS}>
                <ErrorCarga titulo="No se pudo cargar la lista de frentes." mensaje={errorCarga} onReintentar={cargar} />
              </FilaEstado>
            )}
            {!cargando && !errorCarga && pagina.length === 0 && (
              <FilaEstado columnas={COLUMNAS}>
                {hayFiltros ? (
                  <VacioSinResultados titulo="Ningún frente coincide con estos filtros" onLimpiar={limpiar} />
                ) : (
                  <VacioSinDatos titulo="Todavía no hay frentes" texto="Cuando crees uno, aparecerá aquí." accion={creando ? null : { texto: 'Nuevo frente', onClick: () => setCreando(true) }} />
                )}
              </FilaEstado>
            )}
            {!cargando &&
              pagina.map((f) => {
                const ruta = `/configuracion/frentes/${f.id}`;
                const personas = f.usuarioIds?.length ?? 0;
                return (
                  <tr key={f.id} className={p.rowLink} onClick={() => navigate(ruta)}>
                    <td>
                      <span className={p.strong}>{f.nombre}</span>
                    </td>
                    <td className={p.nowrap}>{f.codigo ?? <span className={r.secundario}>Sin código</span>}</td>
                    <td>{f.proyecto?.nombre}</td>
                    <td>{f.etapa ?? <span className={r.secundario}>—</span>}</td>
                    <td className={p.nowrap}>{personas > 0 ? `${personas} ${personas === 1 ? 'persona' : 'personas'}` : <span className={r.secundario}>Sin personas</span>}</td>
                    <td className={p.num}>
                      <Link to={ruta} className={a.enlaceFila} onClick={(e) => e.stopPropagation()}>
                        Aprobadores
                      </Link>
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
            Mostrando {pagina.length} de {sortedRows.length} {sortedRows.length === 1 ? 'frente' : 'frentes'}
            {sinPersonas > 0 && ` · ${sinPersonas} sin personas asignadas`}
          </span>
          {paginas > 1 && (
            <span className={r.paginas}>
              <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                ‹ Anterior
              </button>
              Página {page} de {paginas}
              <button type="button" disabled={page >= paginas} onClick={() => setPage(page + 1)}>
                Siguiente ›
              </button>
            </span>
          )}
        </div>
      )}
    </section>
  );
}
