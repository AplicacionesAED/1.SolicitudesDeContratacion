// Especialidades (rediseno 2026-10-09). Antes era un CRUD plano; ahora muestra el USO real del catalogo:
//  - cuantos terceros tiene cada especialidad (y cuales), cuales no se usan nunca (candidatas a limpiar),
//  - posibles duplicadas ("Estructura" / "Estructuras") con un boton para FUSIONARLAS moviendo a sus terceros,
//  - y no deja borrar una que esta en uso (los terceros la perderian en silencio): se fusiona o se libera antes.
// Rediseno 2026-12-02 (mockup "Especialidades"): franja de cifras, aviso de duplicadas y tarjeta "Catalogo" con vistas por uso,
// fila para agregar, buscador y tabla con acciones de texto (Editar, Fusionar, Eliminar).
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Upload } from 'lucide-react';
import { listEspecialidades, createEspecialidad, updateEspecialidad, removeEspecialidad, importarEspecialidades, listTercerosDeEspecialidad, fusionarEspecialidad } from '../../api/especialidades.js';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, TextInput, Select, Textarea } from '../../components/ui/Field.jsx';
import { Tabs } from '../../components/ui/Tabs.jsx';
import { FilasEsqueleto } from '../../components/ui/Estados.jsx';
import { ErrorCarga, FilaEstado, VacioSinDatos, VacioSinResultados, useAvisos, useConfirmar } from '../../components/estados/index.js';
import { SortHeader } from '../../components/ui/SortHeader.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { useSortableTable, ariaSort } from '../../hooks/useSortableTable.js';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import extra from './Terceros.module.css';

const PAGE_SIZE = 20;

// Clave para detectar nombres casi iguales: sin tildes, sin signos, en minuscula y sin plural final.
function claveNombre(nombre) {
  const base = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return base.replace(/(es|s)$/, '');
}

export function EspecialidadesPage() {
  const [especialidades, setEspecialidades] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [errorCarga, setErrorCarga] = useState(null);
  const avisos = useAvisos();
  const confirmar = useConfirmar();
  const [busqueda, setBusqueda] = useState('');
  const [filtroUso, setFiltroUso] = useState('');
  const [page, setPage] = useState(1);

  const [editandoId, setEditandoId] = useState(null);
  const [form, setForm] = useState({ nombre: '', descripcion: '' });
  const [nuevo, setNuevo] = useState({ nombre: '', descripcion: '' });
  const [importarAbierto, setImportarAbierto] = useState(false);
  const [textoImportar, setTextoImportar] = useState('');
  const [importando, setImportando] = useState(false);

  const [verTerceros, setVerTerceros] = useState(null); // { especialidad, terceros }
  const [aFusionar, setAFusionar] = useState(null); // { origen, destinoId }
  const [procesando, setProcesando] = useState(false);

  function cargar() {
    setCargando(true);
    setErrorCarga(null);
    listEspecialidades()
      .then((res) => setEspecialidades(res.data))
      .catch((err) => {
        setEspecialidades([]);
        setErrorCarga(err.message);
      })
      .finally(() => setCargando(false));
  }
  useEffect(cargar, []);

  const maxUso = Math.max(1, ...especialidades.map((e) => e.total_terceros ?? 0));

  const duplicadas = useMemo(() => {
    const grupos = new Map();
    for (const e of especialidades) {
      const k = claveNombre(e.nombre);
      if (!k) continue;
      grupos.set(k, [...(grupos.get(k) ?? []), e]);
    }
    return [...grupos.values()].filter((g) => g.length > 1);
  }, [especialidades]);

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return especialidades.filter((e) => {
      if (q && !(e.nombre.toLowerCase().includes(q) || (e.descripcion ?? '').toLowerCase().includes(q))) return false;
      if (filtroUso === 'uso' && !(e.total_terceros > 0)) return false;
      if (filtroUso === 'sin-uso' && e.total_terceros > 0) return false;
      return true;
    });
  }, [especialidades, busqueda, filtroUso]);

  const valueGetters = useMemo(() => ({ nombre: (e) => e.nombre, terceros: (e) => e.total_terceros ?? 0 }), []);
  const { sortedRows, sort, toggleSort } = useSortableTable(filtradas, valueGetters);
  const pagina = sortedRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  async function accion(fn, textoOk) {
    setProcesando(true);
    setError(null);
    try {
      await fn();
      if (textoOk) avisos.exito(textoOk);
      cargar();
    } catch (err) {
      setError(err.message);
    } finally {
      setProcesando(false);
    }
  }

  async function handleCrear(e) {
    e.preventDefault();
    await accion(async () => {
      await createEspecialidad({ nombre: nuevo.nombre, descripcion: nuevo.descripcion || null });
      setNuevo({ nombre: '', descripcion: '' });
    }, null);
  }

  async function guardarEdicion(id) {
    await accion(async () => {
      await updateEspecialidad(id, { nombre: form.nombre, descripcion: form.descripcion || null });
      setEditandoId(null);
    }, null);
  }

  async function abrirTerceros(especialidad) {
    setError(null);
    try {
      const res = await listTercerosDeEspecialidad(especialidad.id);
      setVerTerceros({ especialidad, terceros: res.data });
    } catch (err) {
      setError(err.message);
    }
  }

  async function confirmarFusion() {
    const { origen, destinoId } = aFusionar;
    setAFusionar(null);
    await accion(() => fusionarEspecialidad(origen.id, Number(destinoId)), `"${origen.nombre}" se fusionó y sus terceros pasaron a la especialidad elegida.`);
  }

  async function confirmarEliminar(e) {
    const ok = await confirmar({ titulo: `¿Eliminar la especialidad ${e.nombre}?`, texto: 'Ningún tercero la tiene asignada. Esta acción no se puede deshacer.', boton: 'Eliminar' });
    if (!ok) return;
    await accion(() => removeEspecialidad(e.id), `Se eliminó "${e.nombre}".`);
  }

  async function handleImportar(e) {
    e.preventDefault();
    setImportando(true);
    setError(null);
    try {
      const nombres = textoImportar.split('\n').map((n) => n.trim()).filter(Boolean);
      const res = await importarEspecialidades(nombres);
      avisos.exito(`Se crearon ${res.data.created}, se omitieron ${res.data.skipped} (ya existían).`);
      setTextoImportar('');
      setImportarAbierto(false);
      cargar();
    } catch (err) {
      setError(err.message);
    } finally {
      setImportando(false);
    }
  }

  const enUso = especialidades.filter((e) => e.total_terceros > 0).length;
  const masComun = [...especialidades].sort((a, b) => (b.total_terceros ?? 0) - (a.total_terceros ?? 0))[0];
  const opcionesDestino = (origen) => especialidades.filter((e) => e.id !== origen?.id);
  const paginas = Math.max(1, Math.ceil(sortedRows.length / PAGE_SIZE));
  const vistas = [
    { key: '', label: 'Todas', badge: especialidades.length },
    { key: 'uso', label: 'En uso', badge: enUso },
    { key: 'sin-uso', label: 'Sin usar', badge: especialidades.length - enUso },
  ];

  return (
    <div className={p.page}>
      <BackLink to="/terceros">Terceros</BackLink>
      <div className={p.header}>
        <div className={p.headerText}>
          <h1 className={p.title}>Especialidades</h1>
          <p className={p.subtitle}>El catálogo con el que se clasifica a los terceros. Unifica nombres repetidos y limpia los que nadie usa.</p>
        </div>
        <div className={p.actions}>
          <Button type="button" variant="secondary" onClick={() => setImportarAbierto(true)}>
            <Upload size={16} aria-hidden="true" /> Importar varias
          </Button>
        </div>
      </div>

      <section className={p.kpis} aria-label="Resumen">
        <div className={p.kpi}>
          <span className={p.kpiLabel}>Especialidades</span>
          <span className={r.cifra}>{cargando ? '—' : especialidades.length}</span>
          <span className={r.kpiNota}>en el catálogo</span>
        </div>
        <div className={p.kpi}>
          <span className={p.kpiLabel}>En uso</span>
          <span className={`${r.cifra} ${r.cifraChica}`}>{cargando ? '—' : enUso}</span>
          <span className={r.kpiNota}>{masComun?.total_terceros ? `la más común: ${masComun.nombre} (${masComun.total_terceros})` : 'ninguna asignada'}</span>
        </div>
        <div className={p.kpi}>
          <span className={p.kpiLabel}>Sin usar</span>
          <span className={`${r.cifra} ${r.cifraChica}`}>{cargando ? '—' : especialidades.length - enUso}</span>
          <span className={r.kpiNota}>candidatas a eliminar</span>
        </div>
        <div className={p.kpi}>
          <span className={p.kpiLabel}>Nombres parecidos</span>
          <span className={r.cifraPildora}>
            <span className={`${extra.pildora} ${duplicadas.length > 0 ? extra.pildoraAviso : extra.pildoraNeutra}`}>{duplicadas.length === 1 ? '1 grupo' : `${duplicadas.length} grupos`}</span>
          </span>
          <span className={r.kpiNota}>{duplicadas.length > 0 ? 'conviene fusionarlos' : 'sin repetidos'}</span>
        </div>
      </section>

      {error && (
        <p className={p.error} role="alert">
          {error}
        </p>
      )}

      {duplicadas.length > 0 && (
        <section className={extra.duplicadas} aria-label="Posibles duplicadas">
          <div className={extra.duplicadasCabeza}>
            <span className={extra.duplicadasIcono} aria-hidden="true">
              !
            </span>
            <strong>Posibles duplicadas: fusiónalas para no repartir a los terceros</strong>
          </div>
          {duplicadas.slice(0, 4).map((grupo) => {
            const [principal, ...resto] = [...grupo].sort((a, b) => (b.total_terceros ?? 0) - (a.total_terceros ?? 0));
            return (
              <div key={principal.id} className={extra.duplicadaFila}>
                <span>
                  {grupo.map((e, i) => (
                    <span key={e.id}>
                      {i > 0 && (i === grupo.length - 1 ? ' y ' : ', ')}
                      <strong>{e.nombre}</strong> <span className={r.secundario}>({e.total_terceros ?? 0})</span>
                    </span>
                  ))}
                </span>
                <Button type="button" variant="secondary" onClick={() => setAFusionar({ origen: resto[0], destinoId: String(principal.id) })}>
                  Fusionar en «{principal.nombre}»
                </Button>
              </div>
            );
          })}
        </section>
      )}

      <section className={p.lista}>
        <div className={p.listaCabeza}>
          <h2 className={p.listaTitulo}>Catálogo</h2>
          <Tabs
            ariaLabel="Filtrar por uso"
            value={filtroUso}
            onChange={(k) => {
              setFiltroUso(k);
              setPage(1);
            }}
            tabs={vistas.map((v) => ({ ...v, badge: cargando ? null : v.badge }))}
          />
        </div>
        <form className={extra.agregarFila} onSubmit={handleCrear}>
          <input type="text" className={extra.agregarNombre} aria-label="Nueva especialidad" placeholder="Nueva especialidad, ej.: Impermeabilización" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} required />
          <input type="text" className={extra.agregarDesc} aria-label="Descripción" placeholder="Para qué sirve (opcional)" value={nuevo.descripcion} onChange={(e) => setNuevo({ ...nuevo, descripcion: e.target.value })} />
          <Button type="submit" variant="primary" disabled={procesando || !nuevo.nombre.trim()}>
            <Plus size={16} aria-hidden="true" /> Agregar
          </Button>
        </form>
        <div className={r.herramientas}>
          <label className={r.buscador}>
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="Buscar especialidades"
              placeholder="Buscar por nombre o descripción"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                setPage(1);
              }}
            />
          </label>
          {busqueda && (
            <button
              type="button"
              className={r.limpiar}
              onClick={() => {
                setBusqueda('');
                setPage(1);
              }}
            >
              Limpiar búsqueda
            </button>
          )}
        </div>

        <div className={p.tableWrap} data-lenis-prevent aria-busy={cargando}>
          <table className={p.table}>
            <thead>
              <tr>
                <th aria-sort={ariaSort(sort, 'nombre')}><SortHeader label="Especialidad" sortKey="nombre" sort={sort} onSort={toggleSort} /></th>
                <th className={extra.colUso} aria-sort={ariaSort(sort, 'terceros')}><SortHeader label="Terceros que la tienen" sortKey="terceros" sort={sort} onSort={toggleSort} /></th>
                <th className={p.num}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cargando && <FilasEsqueleto columnas={3} />}
              {!cargando && errorCarga && (
                <FilaEstado columnas={3}>
                  <ErrorCarga titulo="No se pudo cargar la lista de especialidades." mensaje={errorCarga} onReintentar={cargar} />
                </FilaEstado>
              )}
              {!cargando && !errorCarga && pagina.length === 0 && (
                <FilaEstado columnas={3}>
                  {especialidades.length === 0 ? (
                    <VacioSinDatos titulo="Todavía no hay especialidades" texto="Agrega una arriba o importa varias a la vez." />
                  ) : (
                    <VacioSinResultados
                      titulo="Ninguna especialidad coincide con estos filtros"
                      onLimpiar={() => {
                        setBusqueda('');
                        setFiltroUso('');
                      }}
                    />
                  )}
                </FilaEstado>
              )}
              {!cargando &&
                pagina.map((e) =>
                  editandoId === e.id ? (
                    <tr key={e.id}>
                      <td colSpan={2}>
                        <div className={extra.editarFila}>
                          <input type="text" className={extra.agregarNombre} aria-label="Nombre" placeholder="Nombre de la especialidad" value={form.nombre} onChange={(ev) => setForm({ ...form, nombre: ev.target.value })} />
                          <input type="text" className={extra.agregarDesc} aria-label="Descripción" placeholder="Para qué sirve esta especialidad" value={form.descripcion} onChange={(ev) => setForm({ ...form, descripcion: ev.target.value })} />
                        </div>
                      </td>
                      <td className={p.num}>
                        <span className={extra.accionesFila}>
                          <Button type="button" variant="primary" onClick={() => guardarEdicion(e.id)} disabled={procesando}>
                            Guardar
                          </Button>
                          <Button type="button" variant="secondary" onClick={() => setEditandoId(null)}>
                            Cancelar
                          </Button>
                        </span>
                      </td>
                    </tr>
                  ) : (
                    <tr key={e.id}>
                      <td>
                        <span className={p.dosLineas}>
                          <span className={p.strong}>{e.nombre}</span>
                          <span>{e.descripcion || 'Sin descripción'}</span>
                        </span>
                      </td>
                      <td>
                        <span className={extra.usoCelda}>
                          {e.total_terceros > 0 ? (
                            <button type="button" className={extra.usoNumero} onClick={() => abrirTerceros(e)} title="Ver los terceros">
                              {e.total_terceros}
                            </button>
                          ) : (
                            <span className={extra.usoCero}>0</span>
                          )}
                          <span className={extra.usoPista} aria-hidden="true">
                            <span style={{ width: `${Math.round(((e.total_terceros ?? 0) / maxUso) * 100)}%` }} />
                          </span>
                        </span>
                      </td>
                      <td className={p.num}>
                        <span className={extra.accionesFila}>
                          <button
                            type="button"
                            className={extra.accionTexto}
                            onClick={() => {
                              setEditandoId(e.id);
                              setForm({ nombre: e.nombre, descripcion: e.descripcion ?? '' });
                            }}
                          >
                            Editar
                          </button>
                          <button type="button" className={extra.accionTexto} onClick={() => setAFusionar({ origen: e, destinoId: '' })}>
                            Fusionar
                          </button>
                          <button
                            type="button"
                            className={`${extra.accionTexto} ${extra.accionPeligro}`}
                            disabled={e.total_terceros > 0}
                            title={e.total_terceros > 0 ? 'Está en uso: fusiónala con otra primero' : 'Eliminar del catálogo'}
                            onClick={() => confirmarEliminar(e)}
                          >
                            Eliminar
                          </button>
                        </span>
                      </td>
                    </tr>
                  )
                )}
            </tbody>
          </table>
        </div>
        {!cargando && (
          <div className={p.listaPie}>
            <span>
              Mostrando {pagina.length} de {sortedRows.length} {sortedRows.length === 1 ? 'especialidad' : 'especialidades'}
            </span>
            {paginas > 1 ? (
              <span className={r.paginas}>
                <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  ‹ Anterior
                </button>
                Página {page} de {paginas}
                <button type="button" disabled={page >= paginas} onClick={() => setPage(page + 1)}>
                  Siguiente ›
                </button>
              </span>
            ) : (
              <span>Una especialidad en uso no se elimina: fusiónala con otra primero.</span>
            )}
          </div>
        )}
      </section>

      <Modal open={!!verTerceros} onClose={() => setVerTerceros(null)} title={verTerceros ? `Terceros con «${verTerceros.especialidad.nombre}»` : ''} footer={<Button variant="secondary" onClick={() => setVerTerceros(null)}>Cerrar</Button>}>
        {verTerceros && (
          <ul className={extra.listaTerceros}>
            {verTerceros.terceros.map((t) => (
              <li key={t.id}>
                <Link to={`/terceros/${t.id}`}><span>{t.razonSocial}</span><span className={r.secundario}>{t.nit}</span></Link>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      <Modal
        open={!!aFusionar}
        onClose={() => setAFusionar(null)}
        title="Fusionar especialidad"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAFusionar(null)}>Cancelar</Button>
            <Button variant="primary" onClick={confirmarFusion} disabled={!aFusionar?.destinoId || procesando}>Fusionar</Button>
          </>
        }
      >
        {aFusionar && (
          <>
            <p>
              Los terceros que tienen <strong>{aFusionar.origen.nombre}</strong> ({aFusionar.origen.total_terceros ?? 0}) pasarán a la especialidad que elijas y <strong>{aFusionar.origen.nombre}</strong> se eliminará. No se puede deshacer.
            </p>
            <Field label="Fusionar en" required>
              {(a) => (
                <Select {...a} value={aFusionar.destinoId} onChange={(ev) => setAFusionar({ ...aFusionar, destinoId: ev.target.value })}>
                  <option value="">Selecciona...</option>
                  {opcionesDestino(aFusionar.origen).map((e) => (
                    <option key={e.id} value={e.id}>{e.nombre} ({e.total_terceros ?? 0})</option>
                  ))}
                </Select>
              )}
            </Field>
          </>
        )}
      </Modal>

      <Modal
        open={importarAbierto}
        onClose={() => setImportarAbierto(false)}
        title="Importar varias especialidades"
        footer={
          <>
            <Button variant="secondary" onClick={() => setImportarAbierto(false)}>Cancelar</Button>
            <Button variant="primary" onClick={handleImportar} disabled={importando || !textoImportar.trim()}>{importando ? 'Importando...' : 'Importar'}</Button>
          </>
        }
      >
        <p>Una especialidad por línea. Las que ya existan se omiten.</p>
        <Field label="Nombres">
          {(a) => <Textarea {...a} rows={6} value={textoImportar} onChange={(e) => setTextoImportar(e.target.value)} placeholder={'Estructuras\nAcabados\nPlomería'} />}
        </Field>
      </Modal>
    </div>
  );
}
