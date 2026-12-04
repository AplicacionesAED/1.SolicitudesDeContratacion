// Lista de usuarios con el mismo diseno que la del HRMS y Cartera (migracion de diseno 2026-10-09):
// tarjetas de resumen, filtros con etiqueta (rol, estado, primer ingreso, Microsoft), acciones masivas
// (generar contrasenas / activar / inactivar) y la tabla con persona + avatar. Hay pocas cuentas, asi que
// busqueda, orden y paginacion se resuelven en el navegador sobre `GET /usuarios` completo.
// Rediseno 2026-12-02 (mockup "Configuración"): una sola tarjeta con titulo, ayuda y "Nuevo usuario", buscador y filtros
// compactos, la tabla con "Editar" por fila y el pie con el paginador. Las acciones masivas se conservan.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { SortHeader } from '../../components/ui/SortHeader.jsx';
import { FilasEsqueleto } from '../../components/ui/Estados.jsx';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados, useAvisos } from '../../components/estados/index.js';
import { Modal } from '../../components/ui/Modal.jsx';
import { Checkbox } from '../../components/ui/Checkbox.jsx';
import { ariaSort, useSortableTable } from '../../hooks/useSortableTable.js';
import { listUsuarios, accionMasivaUsuarios } from '../../api/usuarios.js';
import { listRoles } from '../../api/roles.js';
import { ROL_LABELS } from '../../utils/permisos.js';
import { iniciales } from './usuarioUtils.js';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import a from './AccesosLayout.module.css';

const PAGE_SIZE = 20;

const ACCIONES = {
  activar: { titulo: 'Activar cuentas', texto: 'Las cuentas seleccionadas podrán iniciar sesión.', boton: 'Activar' },
  inactivar: { titulo: 'Inactivar cuentas', texto: 'Las cuentas seleccionadas no podrán iniciar sesión hasta que las actives de nuevo.', boton: 'Inactivar' },
};

const etiquetaRol = (rol) => ROL_LABELS[rol] ?? rol;

function haceCuanto(valor) {
  const dias = Math.floor((Date.now() - new Date(valor).getTime()) / 86400000);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'ayer';
  if (dias < 7) return `hace ${dias} días`;
  if (dias < 30) return `hace ${Math.floor(dias / 7) === 1 ? '1 semana' : `${Math.floor(dias / 7)} semanas`}`;
  return `hace ${Math.floor(dias / 30) === 1 ? '1 mes' : `${Math.floor(dias / 30)} meses`}`;
}

const fechaCorta = (valor) => new Date(valor).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/ de /g, ' ');

const VALORES_ORDEN = {
  nombre: (u) => u.nombre,
  roles: (u) => (u.roles ?? []).map(etiquetaRol).join(', '),
  ultimo_acceso: (u) => (u.ultima_conexion ? new Date(u.ultima_conexion).getTime() : null),
  estado: (u) => (u.activo ? 0 : 1),
};

export function UsuariosPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [todos, setTodos] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [filtroRol, setFiltroRol] = useState(searchParams.get('rol') ?? ''); // ?rol= viene del enlace "Cuentas" de Roles
  const [filtroEstado, setFiltroEstado] = useState('');
  const [filtroMicrosoft, setFiltroMicrosoft] = useState('');
  const [page, setPage] = useState(1);
  const [seleccion, setSeleccion] = useState(() => new Set());
  const [confirmar, setConfirmar] = useState(null); // clave de ACCIONES
  const [ejecutando, setEjecutando] = useState(false);
  const avisos = useAvisos();

  useEffect(() => {
    listRoles()
      .then((res) => setRoles(res.data.map((rol) => rol.nombre)))
      .catch(() => {});
  }, []);

  const cargar = useCallback(() => {
    setLoading(true);
    setError(null);
    listUsuarios()
      .then((res) => {
        setTodos(res.data);
        setSeleccion(new Set());
      })
      .catch((err) => {
        setTodos([]);
        setError(err.message);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return todos.filter((u) => {
      if (q && !`${u.nombre} ${u.email} ${u.cargo ?? ''}`.toLowerCase().includes(q)) return false;
      if (filtroRol && !(u.roles ?? []).includes(filtroRol)) return false;
      if (filtroEstado && String(u.activo) !== filtroEstado) return false;
      if (filtroMicrosoft === 'vinculada' && !u.microsoft_id) return false;
      if (filtroMicrosoft === 'sin' && u.microsoft_id) return false;
      return true;
    });
  }, [todos, busqueda, filtroRol, filtroEstado, filtroMicrosoft]);

  const { sortedRows, sort, toggleSort } = useSortableTable(filtrados, VALORES_ORDEN);
  const usuarios = sortedRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const paginas = Math.max(1, Math.ceil(sortedRows.length / PAGE_SIZE));

  const todasMarcadas = usuarios.length > 0 && usuarios.every((u) => seleccion.has(u.id));
  const alternar = (id) =>
    setSeleccion((prev) => {
      const siguiente = new Set(prev);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });
  const alternarTodas = () => setSeleccion(todasMarcadas ? new Set() : new Set(usuarios.map((u) => u.id)));

  async function ejecutarAccion() {
    setEjecutando(true);
    try {
      const res = await accionMasivaUsuarios([...seleccion], confirmar);
      const accion = confirmar;
      setConfirmar(null);
      avisos.exito(`${res.data.procesados} cuenta(s) ${accion === 'activar' ? 'activadas' : 'inactivadas'}.`);
      cargar();
    } catch (err) {
      setConfirmar(null);
      avisos.error(err.message);
    } finally {
      setEjecutando(false);
    }
  }

  const cambiarFiltro = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };
  const hayFiltros = busqueda !== '' || filtroRol !== '' || filtroEstado !== '' || filtroMicrosoft !== '';
  const limpiar = () => {
    setBusqueda('');
    setFiltroRol('');
    setFiltroEstado('');
    setFiltroMicrosoft('');
    setPage(1);
  };

  const COLUMNAS = 6;

  return (
    <section className={p.lista} aria-label="Usuarios">
      <div className={p.listaCabeza}>
        <div className={`${p.headerText} ${a.cabeceraTexto}`}>
          <h2 className={a.seccionTitulo}>Usuarios</h2>
          <span className={a.seccionAyuda}>Entran con su cuenta del portal AED. Aquí se les asignan los roles que definen qué pueden hacer.</span>
        </div>
        <Button variant="primary" onClick={() => navigate('/configuracion/usuarios/nueva')}>
          <Plus size={16} aria-hidden="true" /> Nuevo usuario
        </Button>
      </div>

      <div className={r.herramientas}>
        <label className={r.buscador}>
          <Search size={16} aria-hidden="true" />
          <input type="search" placeholder="Buscar por nombre, correo o cargo…" value={busqueda} onChange={cambiarFiltro(setBusqueda)} aria-label="Buscar usuarios" />
        </label>
        <select className={r.selector} aria-label="Rol" value={filtroRol} onChange={cambiarFiltro(setFiltroRol)}>
          <option value="">Rol: Todos</option>
          {roles.map((nombre) => (
            <option key={nombre} value={nombre}>
              Rol: {etiquetaRol(nombre)}
            </option>
          ))}
        </select>
        <select className={r.selector} aria-label="Estado" value={filtroEstado} onChange={cambiarFiltro(setFiltroEstado)}>
          <option value="">Estado: Todos</option>
          <option value="true">Estado: Activos</option>
          <option value="false">Estado: Inactivos</option>
        </select>
        <select className={r.selector} aria-label="Microsoft" value={filtroMicrosoft} onChange={cambiarFiltro(setFiltroMicrosoft)}>
          <option value="">Microsoft: Todos</option>
          <option value="vinculada">Microsoft: Vinculada</option>
          <option value="sin">Microsoft: Sin vincular</option>
        </select>
        {hayFiltros && (
          <button type="button" className={r.limpiar} onClick={limpiar}>
            Limpiar filtros
          </button>
        )}
      </div>


      {seleccion.size > 0 && (
        <div className={a.barraMasiva} role="region" aria-label="Acciones masivas">
          <strong>{seleccion.size === 1 ? '1 seleccionada' : `${seleccion.size} seleccionadas`}</strong>
          <Button variant="secondary" onClick={() => setConfirmar('activar')}>
            Activar
          </Button>
          <Button variant="secondary" onClick={() => setConfirmar('inactivar')}>
            Inactivar
          </Button>
          <button type="button" className={r.limpiar} onClick={() => setSeleccion(new Set())}>
            Quitar selección
          </button>
        </div>
      )}

      <div className={p.tableWrap} data-lenis-prevent aria-busy={loading}>
        <table className={p.table}>
          <thead>
            <tr>
              <th className={a.colCheck}>
                <Checkbox checked={todasMarcadas} onChange={alternarTodas} aria-label="Seleccionar todas las cuentas de esta página" />
              </th>
              <th aria-sort={ariaSort(sort, 'nombre')}>
                <SortHeader label="Usuario" sortKey="nombre" sort={sort} onSort={toggleSort} />
              </th>
              <th aria-sort={ariaSort(sort, 'roles')}>
                <SortHeader label="Rol" sortKey="roles" sort={sort} onSort={toggleSort} />
              </th>
              <th aria-sort={ariaSort(sort, 'ultimo_acceso')}>
                <SortHeader label="Último ingreso" sortKey="ultimo_acceso" sort={sort} onSort={toggleSort} />
              </th>
              <th aria-sort={ariaSort(sort, 'estado')}>
                <SortHeader label="Estado" sortKey="estado" sort={sort} onSort={toggleSort} />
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
                <ErrorCarga titulo="No se pudo cargar la lista de usuarios." mensaje={error} onReintentar={cargar} />
              </FilaEstado>
            )}
            {!loading && !error && usuarios.length === 0 && (
              <FilaEstado columnas={COLUMNAS}>
                {hayFiltros ? (
                  <VacioSinResultados titulo="Ningún usuario coincide con estos filtros" onLimpiar={limpiar} />
                ) : (
                  <VacioSinDatos titulo="Todavía no hay usuarios" texto="Cuando crees uno, aparecerá aquí." accion={{ texto: 'Nuevo usuario', to: '/configuracion/usuarios/nueva' }} />
                )}
              </FilaEstado>
            )}
            {!loading &&
              usuarios.map((u) => (
                <tr key={u.id} className={p.rowLink} onClick={() => navigate(`/configuracion/usuarios/${u.id}`)}>
                  <td className={a.colCheck} onClick={(event) => event.stopPropagation()}>
                    <Checkbox checked={seleccion.has(u.id)} onChange={() => alternar(u.id)} aria-label={`Seleccionar a ${u.nombre}`} />
                  </td>
                  <td>
                    <div className={p.celda}>
                      <span className={`${p.avatar} ${a.avatar}`} aria-hidden="true">
                        {iniciales(u.nombre)}
                      </span>
                      <span className={p.dosLineas}>
                        <span className={p.strong}>{u.nombre}</span>
                        <span>{u.cargo ? `${u.email} · ${u.cargo}` : u.email}</span>
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className={a.insignias}>
                      {(u.roles ?? []).map((rol) => (
                        <Badge key={rol} variant="info">
                          {etiquetaRol(rol)}
                        </Badge>
                      ))}
                    </span>
                  </td>
                  <td className={p.nowrap}>
                    {u.ultima_conexion ? (
                      <span className={p.dosLineas}>
                        <span>{haceCuanto(u.ultima_conexion)}</span>
                        <span>{fechaCorta(u.ultima_conexion)}</span>
                      </span>
                    ) : (
                      <span className={r.secundario}>Nunca</span>
                    )}
                  </td>
                  <td>
                    <span className={a.insignias}>
                      <Badge variant={u.activo ? 'success' : 'neutral'}>
                        {u.activo ? 'Activo' : 'Inactivo'}
                      </Badge>
                      {u.microsoft_id && <Badge variant="neutral">Microsoft</Badge>}
                    </span>
                  </td>
                  <td className={p.num}>
                    <Link to={`/configuracion/usuarios/${u.id}`} className={a.enlaceFila} onClick={(e) => e.stopPropagation()}>
                      Editar
                    </Link>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {!loading && (
        <div className={p.listaPie}>
          <span>
            Mostrando {usuarios.length} de {sortedRows.length} {sortedRows.length === 1 ? 'cuenta' : 'cuentas'} · {todos.filter((u) => u.activo).length} activas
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

      <Modal
        open={!!confirmar}
        onClose={() => setConfirmar(null)}
        title={confirmar ? ACCIONES[confirmar].titulo : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmar(null)}>
              Cancelar
            </Button>
            <Button variant={confirmar === 'inactivar' ? 'danger' : 'primary'} onClick={ejecutarAccion} disabled={ejecutando}>
              {ejecutando ? 'Procesando...' : confirmar ? ACCIONES[confirmar].boton : ''}
            </Button>
          </>
        }
      >
        {confirmar && (
          <p>
            {ACCIONES[confirmar].texto} <strong>{seleccion.size} cuenta(s)</strong> seleccionada(s). Tu propia cuenta nunca se modifica.
          </p>
        )}
      </Modal>
    </section>
  );
}
