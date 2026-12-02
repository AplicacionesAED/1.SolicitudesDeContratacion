// Traído de la app Evaluaciones de Contratistas (unificación con Contratación, 2026-12-02).
// Una seccion por tipo de importacion: dropzone -> previsualizacion editable -> aplicar.
import { useState } from 'react';
import { importacionesApi } from '../../api/evaluaciones.js';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Checkbox } from '../../components/ui/Checkbox.jsx';
import { Combobox } from '../../components/ui/Combobox.jsx';
import { Dropzone } from './comunes/Dropzone.jsx';
import { Field, Select, TextInput } from '../../components/ui/Field.jsx';
import { BandaBadge } from './comunes/dominio.jsx';
import { EspecialidadSelect, FrenteSelect } from './comunes/selectores.jsx';
import { useOpciones } from './comunes/hooks.js';
import { fecha, hoyISO, mensajeError, nit, puntaje } from './comunes/formato.js';
import p from '../../components/ui/Pagina.module.css';
import s from './Importar.module.css';

// Estado comun: leer archivo, previsualizar, aplicar.
function useImportacion(tipo, onAplicado) {
  const [archivo, setArchivo] = useState(null);
  const [prev, setPrev] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);
  const [resultado, setResultado] = useState(null);

  async function leer(file) {
    setError(null);
    setResultado(null);
    setPrev(null);
    setArchivo(file);
    setCargando(true);
    try {
      const r = await importacionesApi.previsualizar(tipo, file);
      setPrev(r.data);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  async function aplicar(datos) {
    setError(null);
    setCargando(true);
    try {
      const r = await importacionesApi.aplicar(tipo, { archivo: archivo?.name ?? null, ...datos });
      setResultado(r.data);
      setPrev(null);
      onAplicado?.();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  return { archivo, prev, setPrev, cargando, error, resultado, leer, aplicar, reiniciar: () => (setPrev(null), setArchivo(null), setResultado(null)) };
}

function Estado({ imp, textoResultado }) {
  return (
    <>
      {imp.cargando && <p className={p.loading}>Procesando…</p>}
      {imp.error && <div className={p.error}>{imp.error}</div>}
      {imp.resultado && <div className={p.success}>{textoResultado(imp.resultado)}</div>}
    </>
  );
}

const marcar = (lista, i, cambios) => lista.map((x, j) => (j === i ? { ...x, ...cambios } : x));

// Unificación con Contratación: solo se evalúa a TERCEROS. Una fila que no coincide con un tercero se puede vincular aquí; si no,
// no se importa. Los frentes y las especialidades son los de Contratación.
const frenteResumen = (f) => (f ? { id: f.id, codigo: f.codigo, nombre: f.nombre, proyecto: f.proyecto, etapa: f.etapa != null ? `E${f.etapa}` : null } : null);
const terceroResumen = (t) => (t ? { id: t.id, nit: t.nit, razonSocial: t.razonSocial } : null);

function TerceroSelect({ opciones, valor, onElegir }) {
  return (
    <Combobox
      options={opciones.terceros.map((t) => ({ value: t.id, label: `${t.razonSocial}${t.nit ? ` · NIT ${nit(t.nit)}` : ''}` }))}
      value={valor?.id ?? ''}
      onChange={(v) => onElegir(terceroResumen(opciones.terceros.find((t) => t.id === Number(v))))}
      placeholder="Vincular a un tercero…"
      emptyMessage="Sin terceros que coincidan."
    />
  );
}

// Pasos 2 y 3 de la pantalla (rediseño 2026-12-02, mockup Importar): cada importador pone su zona de carga en "2 · Sube el archivo"
// y su previsualización en "3 · Revisa y aplica". Sin previsualización, el paso 3 es una línea con "Aplicar" deshabilitado.
export function TituloPaso({ n, children }) {
  return (
    <h2 className={p.cardTitle}>
      <span className={s.pasoNumero}>{n} ·</span> {children}
    </h2>
  );
}

function PasoCarga({ children }) {
  return (
    <section className={`${p.card} ${s.paso}`}>
      <TituloPaso n={2}>Sube el archivo</TituloPaso>
      <div className={s.carga}>{children}</div>
    </section>
  );
}

function PasoRevision({ hay, estado, children }) {
  if (!hay)
    return (
      <section className={`${p.card} ${s.paso}`}>
        <div className={s.pasoLinea}>
          <TituloPaso n={3}>Revisa y aplica</TituloPaso>
          <span>Aquí verás cuántas filas son nuevas, cuáles coinciden y cuáles tienen avisos.</span>
          <Button variant="secondary" disabled>
            Aplicar
          </Button>
        </div>
        {estado}
      </section>
    );
  return (
    <section className={`${p.card} ${s.paso}`}>
      <TituloPaso n={3}>Revisa y aplica</TituloPaso>
      {estado}
      <div className={s.seccion}>{children}</div>
    </section>
  );
}

// Texto de la zona de carga: qué soltar y, debajo, las columnas que se leen.
function TextoZona({ titulo, ayuda }) {
  return (
    <span className={s.zonaTexto}>
      <strong>{titulo}</strong>
      {ayuda && <span>{ayuda}</span>}
    </span>
  );
}

// ── Informe mensual de seguimiento ──
export function ImportarMensual({ onAplicado, ayuda }) {
  const imp = useImportacion('mensual', onAplicado);
  const opciones = useOpciones();
  const hojas = imp.prev?.hojas ?? [];
  // Por defecto se excluyen las filas duplicadas (ya importadas), las que no tienen calificaciones y las que no tienen tercero.
  const incluida = (e) => Boolean(e.tercero) && (e.incluir === undefined ? !e.duplicada && e.puntaje !== null : e.incluir);
  const editarHoja = (h, cambios) => imp.setPrev({ ...imp.prev, hojas: marcar(hojas, h, cambios) });
  const editarFila = (h, i, cambios) => editarHoja(h, { evaluaciones: marcar(hojas[h].evaluaciones, i, cambios) });
  const validas = hojas.filter((h) => !h.omitida);
  const total = validas.reduce((n, h) => n + h.evaluaciones.filter(incluida).length, 0);
  const sinFecha = validas.filter((h) => !h.fecha && h.evaluaciones.some(incluida));

  return (
    <>
      <PasoCarga>
        <Dropzone aceptar=".xlsx,.xls,.xlsm" texto={<TextoZona titulo="Suelta aquí el Excel del informe mensual de seguimiento" ayuda={ayuda} />} onArchivos={([f]) => imp.leer(f)} disabled={imp.cargando} />
      </PasoCarga>
      <PasoRevision hay={Boolean(imp.prev)} estado={<Estado imp={imp} textoResultado={(r) => `Listo: ${r.creadas} evaluaciones de seguimiento registradas${r.sinTercero ? ` (${r.sinTercero} sin tercero no se importaron)` : ''}.`} />}>
        {imp.prev && (
          <>
            <div className={s.resumen}>
              <span>
                <strong>{imp.prev.resumen.evaluaciones}</strong> filas en {imp.prev.resumen.hojas} hojas
              </span>
              {imp.prev.resumen.conAviso > 0 && <Badge variant="warning">{imp.prev.resumen.conAviso} con diferencia frente al total del archivo</Badge>}
              {imp.prev.resumen.duplicadas > 0 && <Badge variant="neutral">{imp.prev.resumen.duplicadas} ya importadas (excluidas)</Badge>}
              {imp.prev.resumen.sinTercero > 0 && <Badge variant="warning">{imp.prev.resumen.sinTercero} sin tercero en Contratación (vincúlalos o no se importan)</Badge>}
            </div>
            {hojas.map((h, hi) =>
              h.omitida ? (
                <p key={h.hoja} className={p.muted}>
                  Hoja “{h.hoja}” omitida: {h.motivo}
                </p>
              ) : (
                <div key={h.hoja} className={s.hoja}>
                  <div className={p.formRow}>
                    <Field label={`Hoja “${h.hoja}” · obra`}>{(a) => <TextInput {...a} value={h.obraEtapa ?? ''} disabled />}</Field>
                    <Field label="Frente" helper={h.frente ? '' : 'No se reconoció: elígelo'}>{(a) => <FrenteSelect {...a} frentes={opciones.frentes} value={h.frente?.id ?? null} onChange={(id) => editarHoja(hi, { frente: frenteResumen(opciones.frentes.find((f) => f.id === id)) })} />}</Field>
                    <Field label="Fecha del informe" required error={!h.fecha ? 'Falta' : null}>{(a) => <TextInput {...a} type="date" max={hoyISO()} value={h.fecha ?? ''} onChange={(e) => editarHoja(hi, { fecha: e.target.value || null })} />}</Field>
                  </div>
                  <div className={p.tableWrap} data-lenis-prevent>
                    <table className={p.table}>
                      <thead>
                        <tr>
                          <th>Incluir</th>
                          <th>Fila</th>
                          <th>Contratista</th>
                          <th>Calificaciones</th>
                          <th className={p.num}>Puntaje</th>
                          <th className={p.num}>Archivo</th>
                          <th>Aviso</th>
                        </tr>
                      </thead>
                      <tbody>
                        {h.evaluaciones.map((e, i) => (
                          <tr key={e.filaArchivo} className={incluida(e) ? '' : s.excluida}>
                            <td>
                              <Checkbox aria-label={`Incluir fila ${e.filaArchivo}`} checked={incluida(e)} disabled={!e.tercero} onChange={(ev) => editarFila(hi, i, { incluir: ev.target.checked })} />
                            </td>
                            <td>{e.filaArchivo}</td>
                            <td>
                              <div className={p.strong}>{e.contratista}</div>
                              {e.tercero ? <div className={p.muted}>{e.tercero.razonSocial} · NIT {nit(e.tercero.nit)}</div> : <TerceroSelect opciones={opciones} valor={null} onElegir={(t) => editarFila(hi, i, { tercero: t })} />}
                            </td>
                            <td className={p.nowrap}>{e.calificaciones.map((c) => (c === null ? '–' : c)).join(' · ')}</td>
                            <td className={p.num}>
                              {puntaje(e.puntaje)} <BandaBadge banda={e.banda} corto />
                            </td>
                            <td className={p.num}>{puntaje(e.puntajeArchivo)}</td>
                            <td>
                              {e.duplicada && <Badge variant="neutral">Ya importada</Badge>} {e.aviso && <span className={s.aviso}>{e.aviso}</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )
            )}
            {sinFecha.length > 0 && <div className={p.warning}>Falta la fecha en: {sinFecha.map((h) => h.hoja).join(', ')}.</div>}
            <div className={s.acciones}>
              <Button
                onClick={() => imp.aplicar({ hojas: validas.map((h) => ({ ...h, evaluaciones: h.evaluaciones.filter(incluida) })).filter((h) => h.evaluaciones.length) })}
                disabled={imp.cargando || !total || sinFecha.length > 0}
              >
                Registrar {total} evaluaciones de seguimiento
              </Button>
              <Button variant="ghost" onClick={imp.reiniciar}>
                Descartar
              </Button>
            </div>
          </>
        )}
      </PasoRevision>
    </>
  );
}

// ── PDF ──
export function ImportarPdf({ onAplicado, ayuda }) {
  const opciones = useOpciones();
  const [items, setItems] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);
  const [resultado, setResultado] = useState(null);

  async function leer(files) {
    setError(null);
    setResultado(null);
    setCargando(true);
    const nuevos = [];
    for (const f of files) {
      try {
        const r = await importacionesApi.previsualizar('pdf', f);
        nuevos.push({ ...r.data, incluir: !r.data.duplicada });
      } catch (e) {
        nuevos.push({ archivo: f.name, error: mensajeError(e), incluir: false });
      }
    }
    setItems((x) => [...x, ...nuevos]);
    setCargando(false);
  }

  const editar = (i, cambios) => setItems((x) => marcar(x, i, cambios));
  const incluidos = items.filter((x) => x.incluir && !x.error);
  const incompletos = incluidos.filter((x) => !x.tercero || !(x.puntaje >= 0 && x.puntaje <= 500) || !x.fecha);

  async function aplicar() {
    setError(null);
    setCargando(true);
    try {
      const r = await importacionesApi.aplicar('pdf', { items: incluidos });
      setResultado(r.data);
      setItems([]);
      onAplicado?.();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <>
      <PasoCarga>
        <Dropzone aceptar=".pdf" multiple texto={<TextoZona titulo="Suelta aquí uno o varios PDF de evaluaciones" ayuda={ayuda} />} onArchivos={leer} disabled={cargando} />
      </PasoCarga>
      <PasoRevision
        hay={items.length > 0}
        estado={
          <>
            {cargando && <p className={p.loading}>Leyendo…</p>}
            {error && <div className={p.error}>{error}</div>}
            {resultado && <div className={p.success}>Listo: {resultado.creadas} evaluaciones registradas.</div>}
          </>
        }
      >
        {items.map((it, i) =>
          it.error ? (
            <div key={`${it.archivo}-${i}`} className={p.error}>
              {it.archivo}: {it.error}
            </div>
          ) : (
            <div key={`${it.archivo}-${i}`} className={`${s.hoja} ${it.incluir ? '' : s.excluida}`}>
              <div className={s.pdfCabeza}>
                <Checkbox label={<strong>{it.archivo}</strong>} checked={it.incluir} onChange={(e) => editar(i, { incluir: e.target.checked })} />
                {it.duplicada && <Badge variant="neutral">Ya importada</Badge>}
                {it.faltantes.length > 0 && <Badge variant="warning">Revisa: {it.faltantes.join(', ')}</Badge>}
              </div>
              <div className={p.formRow}>
                <Field label="Tipo">
                  {(a) => (
                    <Select {...a} value={it.tipo} onChange={(e) => editar(i, { tipo: e.target.value })}>
                      <option value="EI">EI · Inicial</option>
                      <option value="ES">ES · Seguimiento</option>
                      <option value="EF">EF · Final</option>
                    </Select>
                  )}
                </Field>
                <Field label="Tercero" helper={it.contratista ? `En el PDF: ${it.contratista}` : null}>{() => <TerceroSelect opciones={opciones} valor={it.tercero} onElegir={(t) => editar(i, { tercero: t, faltantes: it.faltantes.filter((x) => x !== 'tercero' || !t) })} />}</Field>
              </div>
              <div className={p.formRow}>
                <Field label="Frente">{(a) => <FrenteSelect {...a} frentes={opciones.frentes} value={it.frente?.id ?? null} onChange={(id) => editar(i, { frente: frenteResumen(opciones.frentes.find((f) => f.id === id)) })} vacio={it.frenteTexto ? `Sin frente (${it.frenteTexto})` : 'Sin frente'} />}</Field>
                <Field label="Especialidad">{(a) => <EspecialidadSelect {...a} especialidades={opciones.especialidades} value={it.especialidad?.id ?? null} onChange={(id) => editar(i, { especialidad: id ? { id } : null })} />}</Field>
                <Field label="Puntaje (0-500)">{(a) => <TextInput {...a} type="number" min={0} max={500} step="0.1" value={it.puntaje ?? ''} onChange={(e) => editar(i, { puntaje: e.target.value === '' ? null : Number(e.target.value) })} />}</Field>
                <Field label="Fecha">{(a) => <TextInput {...a} type="date" max={hoyISO()} value={it.fecha ?? ''} onChange={(e) => editar(i, { fecha: e.target.value || null })} />}</Field>
              </div>
            </div>
          )
        )}
        {items.length > 0 && (
          <div className={s.acciones}>
            <Button onClick={aplicar} disabled={cargando || !incluidos.length || incompletos.length > 0}>
              Agregar {incluidos.length} evaluaciones
            </Button>
            <Button variant="ghost" onClick={() => setItems([])}>
              Descartar todo
            </Button>
            {incompletos.length > 0 && <span className={s.aviso}>{incompletos.length} incluido(s) sin tercero, puntaje o fecha.</span>}
          </div>
        )}
      </PasoRevision>
    </>
  );
}

// ── Base historica ──
export function ImportarHistorico({ onAplicado, ayuda }) {
  const imp = useImportacion('historico', onAplicado);
  const opciones = useOpciones();
  const [fechaCorte, setFechaCorte] = useState(hoyISO());
  const items = imp.prev?.items ?? [];
  const incluidos = items.filter((i) => i.tercero && i.incluir !== false && i.evaluaciones.length);
  const editar = (i, cambios) => imp.setPrev({ ...imp.prev, items: marcar(items, i, cambios) });

  return (
    <>
      <PasoCarga>
        <Dropzone aceptar=".xlsx,.xls,.xlsm" texto={<TextoZona titulo="Suelta aquí la base maestra de evaluaciones (Excel)" ayuda={ayuda} />} onArchivos={([f]) => imp.leer(f)} disabled={imp.cargando} />
      </PasoCarga>
      <PasoRevision hay={Boolean(imp.prev)} estado={<Estado imp={imp} textoResultado={(r) => `Listo: ${r.creadas} evaluaciones registradas${r.omitidas ? `, ${r.omitidas} omitidas porque ya existían` : ''}${r.sinTercero ? `, ${r.sinTercero} filas sin tercero no se importaron` : ''}.`} />}>
        {imp.prev && (
          <>
            <div className={s.resumen}>
              <span>
                <strong>{imp.prev.resumen.filas}</strong> filas · {imp.prev.resumen.evaluaciones} evaluaciones
              </span>
              {imp.prev.resumen.sinTercero > 0 && <Badge variant="warning">{imp.prev.resumen.sinTercero} sin tercero en Contratación (vincúlalos o no se importan)</Badge>}
              {imp.prev.resumen.sinFrente > 0 && <Badge variant="warning">{imp.prev.resumen.sinFrente} sin frente reconocido</Badge>}
            </div>
            <Field label="Fecha de corte" helper="La base no trae fecha de las E.S y E.F (ni de una E.I sin fecha): se registran con esta fecha.">
              {(a) => <TextInput {...a} type="date" max={hoyISO()} value={fechaCorte} onChange={(e) => setFechaCorte(e.target.value)} />}
            </Field>
            <div className={p.tableWrap} data-lenis-prevent>
              <table className={p.table}>
                <thead>
                  <tr>
                    <th>Incluir</th>
                    <th>Fila</th>
                    <th>Contratista</th>
                    <th>Frente</th>
                    <th className={p.num}>E.I</th>
                    <th className={p.num}>E.S</th>
                    <th className={p.num}>E.F</th>
                    <th>Avisos</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it, i) => (
                    <tr key={it.filaArchivo} className={it.incluir === false ? s.excluida : ''}>
                      <td>
                        <Checkbox aria-label={`Incluir fila ${it.filaArchivo}`} checked={Boolean(it.tercero) && it.incluir !== false} disabled={!it.tercero} onChange={(e) => editar(i, { incluir: e.target.checked })} />
                      </td>
                      <td>{it.filaArchivo}</td>
                      <td>
                        <div className={p.strong}>{it.contratista}</div>
                        {it.tercero ? <div className={p.muted}>{it.tercero.razonSocial} · NIT {nit(it.tercero.nit)}</div> : <TerceroSelect opciones={opciones} valor={null} onElegir={(t) => editar(i, { tercero: t, avisos: it.avisos.filter((x) => !x.startsWith('Sin tercero')) })} />}
                      </td>
                      <td className={p.ellipsis}>{it.frente ? [it.frente.codigo, it.frente.nombre].filter(Boolean).join(' · ') : <span className={p.muted}>{it.frenteTexto ?? '—'}</span>}</td>
                      <td className={p.num}>
                        {puntaje(it.ei)}
                        {it.fechaEi && <div className={p.muted}>{fecha(it.fechaEi)}</div>}
                      </td>
                      <td className={p.num}>{puntaje(it.es)}</td>
                      <td className={p.num}>{puntaje(it.ef)}</td>
                      <td>{it.avisos.length ? <span className={s.aviso}>{it.avisos.join(' · ')}</span> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={s.acciones}>
              <Button onClick={() => imp.aplicar({ items: incluidos, fechaCorte })} disabled={imp.cargando || !incluidos.length || !fechaCorte}>
                Importar {incluidos.reduce((n, i) => n + i.evaluaciones.length, 0)} evaluaciones
              </Button>
              <Button variant="ghost" onClick={imp.reiniciar}>
                Descartar
              </Button>
            </div>
          </>
        )}
      </PasoRevision>
    </>
  );
}
