// Lista de roles con el mismo diseno que la del HRMS y Cartera (migracion de diseno 2026-10-09): una fila por rol
// con su tipo (sistema / personalizado), a que pantallas da acceso, el alcance de solicitudes y cuantas cuentas lo
// tienen (enlaza a esas cuentas). La edicion vive en su propia ruta (RolDetallePage.jsx).
// Rediseno 2026-12-02 (mockup "Configuración"): una sola tarjeta con titulo, ayuda y "Nuevo rol", buscador y la tabla con "Ver".
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { SortHeader } from '../../components/ui/SortHeader.jsx';
import { FilasEsqueleto } from '../../components/ui/Estados.jsx';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados } from '../../components/estados/index.js';
import { useSortableTable, ariaSort } from '../../hooks/useSortableTable.js';
import { listRoles, listFuncionalidadesDisponibles } from '../../api/roles.js';
import { ROL_LABELS, ALCANCE_SOLICITUDES_LABELS } from '../../utils/permisos.js';
import { iniciales } from './usuarioUtils.js';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import a from './AccesosLayout.module.css';

const MAX_VISIBLES = 4;

// Etiquetas cortas: el nombre completo de la funcionalidad ("Ver Solicitudes Directas") no cabe repetido en una celda.
const LABEL_CORTO = {
  ver_solicitudes_directas: 'Ver Directas',
  crear_solicitudes_directas: 'Crear Directas',
  ver_solicitudes_indirectas: 'Ver Indirectas',
  crear_solicitudes_indirectas: 'Crear Indirectas',
  ver_terceros: 'Ver Terceros',
  crear_terceros: 'Crear Terceros',
  ver_especialidades: 'Ver Especialidades',
  gestionar_especialidades: 'Especialidades',
};

// Mismo orden de badges en todas las filas (agrupado por modulo); un slug desconocido va al final.
const ORDEN_PERMISOS = Object.keys(LABEL_CORTO);
const ordenarPermisos = (permisos) =>
  [...permisos].sort((a, b) => {
    const ia = ORDEN_PERMISOS.indexOf(a);
    const ib = ORDEN_PERMISOS.indexOf(b);
    return (ia === -1 ? ORDEN_PERMISOS.length : ia) - (ib === -1 ? ORDEN_PERMISOS.length : ib);
  });

const etiquetaRol = (rol) => ROL_LABELS[rol.nombre] ?? rol.nombre;

export function RolesPage() {
  const navigate = useNavigate();
  const [roles, setRoles] = useState([]);
  const [funcionalidades, setFuncionalidades] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busqueda, setBusqueda] = useState('');

  function cargar() {
    setLoading(true);
    setError(null);
    Promise.all([listRoles(), listFuncionalidadesDisponibles()])
      .then(([rolesRes, funcRes]) => {
        setRoles(rolesRes.data);
        setFuncionalidades(funcRes.data);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(cargar, []);

  const valueGetters = useMemo(
    () => ({
      nombre: (rol) => etiquetaRol(rol),
      alcance: (rol) => ALCANCE_SOLICITUDES_LABELS[rol.alcance_solicitudes] ?? rol.alcance_solicitudes,
      usuarios: (rol) => rol.total_usuarios,
    }),
    []
  );
  const { sortedRows, sort, toggleSort } = useSortableTable(roles, valueGetters);

  const q = busqueda.trim().toLowerCase();
  const filas = sortedRows.filter((rol) => !q || etiquetaRol(rol).toLowerCase().includes(q));
  const COLUMNAS = 5;

  return (
    <section className={p.lista} aria-label="Roles y permisos">
      <div className={p.listaCabeza}>
        <div className={`${p.headerText} ${a.cabeceraTexto}`}>
          <h2 className={a.seccionTitulo}>Roles y permisos</h2>
          <span className={a.seccionAyuda}>Cada rol define a qué pantallas entra una cuenta y qué solicitudes alcanza. Aprobar depende de los aprobadores de cada frente.</span>
        </div>
        <Button variant="primary" onClick={() => navigate('/configuracion/roles/nuevo')}>
          <Plus size={16} aria-hidden="true" /> Nuevo rol
        </Button>
      </div>

      <div className={r.herramientas}>
        <label className={r.buscador}>
          <Search size={16} aria-hidden="true" />
          <input type="search" placeholder="Buscar rol…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} aria-label="Buscar rol" />
        </label>
      </div>

      <div className={p.tableWrap} data-lenis-prevent aria-busy={loading}>
        <table className={p.table}>
          <thead>
            <tr>
              <th aria-sort={ariaSort(sort, 'nombre')}>
                <SortHeader label="Rol" sortKey="nombre" sort={sort} onSort={toggleSort} />
              </th>
              <th>Acceso</th>
              <th aria-sort={ariaSort(sort, 'alcance')}>
                <SortHeader label="Solicitudes que ve" sortKey="alcance" sort={sort} onSort={toggleSort} />
              </th>
              <th aria-sort={ariaSort(sort, 'usuarios')}>
                <SortHeader label="Cuentas" sortKey="usuarios" sort={sort} onSort={toggleSort} />
              </th>
              <th>
                <span className={a.soloLector}>Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {loading && <FilasEsqueleto columnas={COLUMNAS} />}
            {!loading && error && (
              <FilaEstado columnas={COLUMNAS}>
                <ErrorCarga titulo="No se pudo cargar la lista de roles." mensaje={error} onReintentar={cargar} />
              </FilaEstado>
            )}
            {!loading && !error && filas.length === 0 && (
              <FilaEstado columnas={COLUMNAS}>
                {q ? (
                  <VacioSinResultados titulo="Ningún rol coincide con estos filtros" onLimpiar={() => setBusqueda('')} />
                ) : (
                  <VacioSinDatos titulo="Todavía no hay roles" texto="Cuando crees uno, aparecerá aquí." accion={{ texto: 'Nuevo rol', to: '/configuracion/roles/nuevo' }} />
                )}
              </FilaEstado>
            )}
            {!loading &&
              filas.map((rol) => {
                const permisos = ordenarPermisos(rol.permisos);
                const visibles = permisos.slice(0, MAX_VISIBLES);
                const ruta = `/configuracion/roles/${encodeURIComponent(rol.nombre)}`;
                return (
                  <tr key={rol.nombre} className={p.rowLink} onClick={() => navigate(ruta)}>
                    <td>
                      <div className={p.celda}>
                        <span className={a.cuadro} aria-hidden="true">
                          {iniciales(etiquetaRol(rol))}
                        </span>
                        <span className={p.dosLineas}>
                          <span className={p.strong}>{etiquetaRol(rol)}</span>
                          <span>{rol.es_admin ? 'Acceso total · rol del sistema' : 'Personalizado'}</span>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={a.insignias}>
                        {rol.es_admin ? (
                          <Badge variant="info">Acceso total</Badge>
                        ) : permisos.length === 0 ? (
                          <span className={r.secundario}>Sin pantallas</span>
                        ) : (
                          <>
                            {visibles.map((slug) => (
                              <Badge key={slug} variant="neutral">
                                {LABEL_CORTO[slug] ?? funcionalidades[slug]?.nombre ?? slug}
                              </Badge>
                            ))}
                            {permisos.length > visibles.length && <Badge variant="info">+{permisos.length - visibles.length}</Badge>}
                          </>
                        )}
                      </span>
                    </td>
                    <td>{rol.es_admin ? 'Todas' : ALCANCE_SOLICITUDES_LABELS[rol.alcance_solicitudes] ?? rol.alcance_solicitudes}</td>
                    <td className={p.nowrap} onClick={(event) => event.stopPropagation()}>
                      {rol.total_usuarios > 0 ? (
                        <Link to={`/configuracion/usuarios?rol=${encodeURIComponent(rol.nombre)}`} className={a.enlaceFila}>
                          {rol.total_usuarios === 1 ? '1 cuenta' : `${rol.total_usuarios} cuentas`}
                        </Link>
                      ) : (
                        <span className={r.secundario}>Sin cuentas</span>
                      )}
                    </td>
                    <td className={p.num}>
                      <Link to={ruta} className={a.enlaceFila} onClick={(e) => e.stopPropagation()}>
                        Ver
                      </Link>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      {!loading && (
        <div className={p.listaPie}>
          <span>
            {filas.length === 1 ? '1 rol' : `${filas.length} roles`} · {roles.reduce((suma, rol) => suma + (rol.total_usuarios ?? 0), 0)} cuentas con rol
          </span>
        </div>
      )}
    </section>
  );
}
