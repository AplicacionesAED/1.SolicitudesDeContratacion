// Detalle de una evaluacion: datos, calificacion por criterio, resultado, calificacion previa e historial; acciones segun estado y permisos.
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { evaluacionesApi } from '../../api/evaluaciones.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { useCarga } from './comunes/hooks.js';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado, useAvisos } from '../../components/estados/index.js';
import { useParametros } from './comunes/hooks.js';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Field, Textarea } from '../../components/ui/Field.jsx';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { EstadoEvaluacion } from './comunes/dominio.jsx';
import { Menu } from './comunes/tabla.jsx';
import { nivelesDe, NA } from './comunes/puntaje.js';
import { fechaLarga, mensajeError, nit, nombrePropio, puntaje, ESTADOS_OBRA, ORIGENES, TIPOS } from './comunes/formato.js';
import { usuarioTienePermiso } from '../../utils/permisos.js';
import p from '../../components/ui/Pagina.module.css';
import s from './EvaluacionDetalle.module.css';
import { CorregirImportadaModal } from './CorregirImportadaModal.jsx';

const ACCIONES = { CORREGIR: 'Datos importados corregidos', CREAR: 'Borrador creado', GUARDAR_BORRADOR: 'Borrador guardado', FINALIZAR: 'Finalizada', EDITAR: 'Corregida', REABRIR: 'Reabierta', ANULAR: 'Anulada', IMPORTAR: 'Importada' };
// Color del punto de cada accion en el historial.
const COLOR_ACCION = { FINALIZAR: '#12b76a', IMPORTAR: '#12b76a', EDITAR: '#2f6690', REABRIR: '#f79009', CORREGIR: '#f79009', ANULAR: '#d92d20' };
// Nombre corto de la banda para la pildora ("Crítico / no conforme" -> "Crítico").
const BANDA_CORTA = { MUY_CONFIABLE: 'Muy confiable', CONFIABLE: 'Confiable', ACEPTABLE: 'Aceptable', CRITICO: 'Crítico' };

// "51" o "50,5": diferencia de puntos sin decimales sobrantes.
const pts = (n) => Number(Math.abs(n).toFixed(1)).toLocaleString('es-CO');
const pct = (peso) => `${(Math.round(peso * 1000) / 10).toLocaleString('es-CO')} %`;
// Marca de tiempo -> 'YYYY-MM-DD' en la hora local (para fechaLarga, que trabaja con fechas sin hora).
const diaLocal = (ts) => {
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? null : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const hora = (ts) => new Date(ts).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });

// Color de los segmentos de un criterio segun la proporcion de la calificacion (2 de 5 = rojo, como el mockup).
function colorNivel(valor, max) {
  const r = valor / max;
  if (r <= 0.4) return '#d92d20';
  if (r <= 0.6) return '#f79009';
  if (r < 1) return '#3ccb7f';
  return '#12b76a';
}

function Pildora({ banda }) {
  if (!banda) return null;
  return (
    <span className={`${s.pildora} ${s[banda.clave] ?? ''}`} title={banda.nombre}>
      {BANDA_CORTA[banda.clave] ?? banda.nombre}
    </span>
  );
}

// Fila etiqueta / valor de la tarjeta "Datos".
function Dato({ k, children }) {
  return (
    <div>
      <dt>{k}</dt>
      <dd className={s.datosValor}>{children ?? '—'}</dd>
    </div>
  );
}
const CAMPOS = { tercero_id: 'Tercero', contratista: 'Razón social', nit: 'NIT', puntaje: 'Puntaje', fecha: 'Fecha', observaciones: 'Observaciones', fortalezas: 'Fortalezas', oportunidades: 'Oportunidades', estado_obra: 'Estado en obra', especialidad_id: 'Especialidad', area_id: 'Área', frente_id: 'Frente', frente_texto: 'Frente (texto)', etapa: 'Etapa', codigo_obra: 'Código de obra', representante: 'Representante', direccion: 'Dirección', celular: 'Celular', correo: 'Correo', justificacion: 'Justificación' };

export default function EvaluacionDetallePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const { usuario } = useAuth();
  const prm = useParametros();
  const { data: e, cargando, error, recargar } = useCarga(() => evaluacionesApi.detalle(id), [id]);
  // Lo que deja el formulario al guardar (location.state.aviso) se muestra como aviso de éxito.
  const avisos = useAvisos();
  useEffect(() => {
    if (state?.aviso) avisos.exito(state.aviso);
  }, [state?.aviso, avisos]);
  const [dialogo, setDialogo] = useState(null); // 'anular' | 'reabrir' | 'eliminar'
  const [motivo, setMotivo] = useState('');
  const [errorAccion, setErrorAccion] = useState(null);
  const [trabajando, setTrabajando] = useState(false);

  if (cargando && !e) return <CargaDetalle />;
  if (error && !e) {
    if (error.status === 404 || error.status === 400) {
      return (
        <div className={p.page}>
          <BackLink to="/evaluaciones">Evaluaciones</BackLink>
          <RegistroNoEncontrado titulo="Esta evaluación no existe o fue eliminada" texto="Revisa el número o búscala en la lista." volverA="/evaluaciones" textoVolver="Volver a evaluaciones" />
        </div>
      );
    }
    return <div className={p.page}><ErrorCarga titulo="No se pudo cargar la evaluación." mensaje={error.message} onReintentar={recargar} /></div>;
  }
  if (!e) return null;

  const puede = (permiso) => usuarioTienePermiso(usuario, permiso);
  const esMiBorrador = e.estado === 'BORRADOR' && e.creador?.id === usuario.id;
  const puedeEditar = e.estado === 'BORRADOR' ? esMiBorrador || puede('editar_evaluaciones') : e.estado === 'FINALIZADA' && puede('editar_evaluaciones');
  const puedeEliminar = (e.estado === 'BORRADOR' && (esMiBorrador || puede('anular_evaluaciones'))) || (e.estado === 'ANULADA' && puede('anular_evaluaciones'));

  async function ejecutar() {
    setErrorAccion(null);
    setTrabajando(true);
    try {
      if (dialogo === 'anular') await evaluacionesApi.anular(id, motivo);
      if (dialogo === 'reabrir') {
        await evaluacionesApi.reabrir(id, motivo);
        navigate(`/evaluaciones/${id}/editar`);
        return;
      }
      if (dialogo === 'eliminar') {
        await evaluacionesApi.eliminar(id);
        navigate('/evaluaciones', { replace: true });
        return;
      }
      setDialogo(null);
      setMotivo('');
      recargar();
    } catch (err) {
      setErrorAccion(mensajeError(err));
    } finally {
      setTrabajando(false);
    }
  }


  const criterios = e.formato?.criterios ?? [];
  const importada = e.origen !== 'FORMULARIO';
  const nombre = nombrePropio(e.contratista);
  const minimo = e.formato?.puntajeMinimo ?? 251;
  const tienePuntaje = e.puntaje !== null && e.puntaje !== undefined && e.estado !== 'BORRADOR';
  const respondidos = criterios.filter((c) => e.respuestas?.[c.id]?.valor !== undefined && e.respuestas?.[c.id]?.valor !== null).length;
  // Alerta como la del cuadro (umbral y racha de Configuración > Parámetros); con el detalle solo se ve la anterior, asi que se avisa de 2 seguidas.
  const umbral = prm?.alertaCritica?.umbral ?? 300;
  const segundaCritica = e.estado === 'FINALIZADA' && tienePuntaje && Number(e.puntaje) < umbral && e.previa && Number(e.previa.puntaje) < umbral;
  const critica = e.estado === 'FINALIZADA' && e.banda?.clave === 'CRITICO';
  const opcionesMas = [
    e.estado === 'FINALIZADA' && puede('editar_evaluaciones') && importada && { texto: 'Corregir datos importados', detalle: 'Tercero, puntaje o fecha mal leídos del archivo', onClick: () => setDialogo('corregir') },
    e.estado === 'FINALIZADA' && puede('editar_evaluaciones') && !importada && { texto: 'Reabrir', detalle: 'Vuelve a borrador para cambiar las calificaciones', onClick: () => setDialogo('reabrir') },
    e.estado !== 'ANULADA' && puede('anular_evaluaciones') && { texto: 'Anular', detalle: 'Deja de contar en el cuadro y el tablero', onClick: () => setDialogo('anular') },
    puedeEliminar && { texto: 'Eliminar', detalle: 'Borra el registro y su historial', onClick: () => setDialogo('eliminar') },
  ].filter(Boolean);
  const frente = e.frente ? [e.frente.codigo, e.frente.nombre].filter(Boolean).join(' · ') : e.frenteTexto;
  const diferencia = tienePuntaje ? Number(e.puntaje) - minimo : null;
  const variacion = tienePuntaje && e.previa ? Number(e.puntaje) - Number(e.previa.puntaje) : null;

  return (
    <div className={p.page}>
      <BackLink to="/evaluaciones">Evaluaciones</BackLink>

      <section className={p.cabecera}>
        <span className={`${p.cabeceraIcono} ${s[`icono${e.tipo}`] ?? ''}`} title={TIPOS[e.tipo]?.nombre}>
          {TIPOS[e.tipo]?.corto}
        </span>
        <div className={p.cabeceraTexto}>
          <div className={s.tituloFila}>
            <h1>{nombre}</h1>
            {e.estado !== 'FINALIZADA' && <EstadoEvaluacion estado={e.estado} />}
          </div>
          <p>
            {e.consecutivo ?? 'Borrador'} · {TIPOS[e.tipo]?.nombre} ·{' '}
            {e.solicitud ? (
              <Link to={`/solicitudes/${e.solicitud.id}`} className={s.subLink}>
                {e.solicitud.consecutivo}
              </Link>
            ) : (
              'sin solicitud'
            )}
          </p>
        </div>
        <div className={s.acciones}>
          {e.estado !== 'BORRADOR' && (
            <button type="button" className={s.boton} onClick={() => window.open(`${import.meta.env.BASE_URL}evaluaciones/${id}/imprimir`, '_blank')}>
              Documento PDF
            </button>
          )}
          {puedeEditar && (
            <button type="button" className={`${s.boton} ${e.estado === 'BORRADOR' ? s.botonPrimario : ''}`} onClick={() => navigate(`/evaluaciones/${id}/editar`)}>
              {e.estado === 'BORRADOR' ? 'Continuar y finalizar' : 'Corregir'}
            </button>
          )}
          {opcionesMas.length > 0 && (
            <span className={s.mas} title="Más acciones">
              <Menu etiqueta={<span aria-label="Más acciones">⋯</span>} opciones={opcionesMas} />
            </span>
          )}
        </div>
      </section>

      {e.estado === 'ANULADA' && (
        <div className={`${p.alerta} ${s.alertaFila}`} role="alert">
          <strong>Anulada.</strong>
          <span>{e.motivoAnulacion}</span>
        </div>
      )}
      {e.estado === 'BORRADOR' && <div className={p.warning}>Es un borrador: no cuenta en el cuadro maestro ni en el tablero hasta finalizarlo.</div>}
      {segundaCritica ? (
        <div className={`${p.alerta} ${s.alertaFila}`} role="alert">
          <strong>Segunda evaluación crítica seguida.</strong>
          <span>
            Este contratista lleva al menos 2 evaluaciones por debajo de {umbral} puntos{e.frente ? ' en el mismo frente' : ''}.
          </span>
        </div>
      ) : (
        critica && (
          <div className={`${p.alerta} ${s.alertaFila}`} role="alert">
            <strong>Evaluación crítica.</strong>
            <span>
              Quedó {pts(diferencia)} puntos por debajo del mínimo ({minimo}).
            </span>
          </div>
        )
      )}

      <div className={p.dosColumnas}>
        <section className={s.criterios}>
          <div className={s.criteriosCabeza}>
            <h2>Calificación por criterio</h2>
            {criterios.length > 0 && (
              <span className={s.contador}>
                {respondidos} de {criterios.length} criterios
              </span>
            )}
          </div>
          {importada && !Object.keys(e.respuestas ?? {}).length ? (
            <div className={s.bloque}>
              <p className={s.nota}>Evaluación importada ({ORIGENES[e.origen]}): el archivo traía solo el puntaje total, sin la calificación de cada criterio.</p>
            </div>
          ) : (
            criterios.map((c) => {
              const r = e.respuestas?.[c.id];
              const det = e.detallePuntaje?.find((d) => d.id === c.id);
              const niveles = nivelesDe(c);
              const nivel = niveles.find((n) => n.valor === r?.valor);
              const max = Math.max(...niveles.map((n) => n.valor), 1);
              const esNa = r?.valor === NA;
              const ajustado = det?.pesoAjustado && Math.abs(det.pesoAjustado - c.peso) > 0.0005;
              return (
                <div key={c.id} className={s.criterio}>
                  <div className={s.criterioTexto}>
                    <div className={s.criterioNombre}>{c.nombre}</div>
                    <div className={s.criterioSub}>
                      {c.norma ? `${c.norma} · ` : ''}pesa {pct(c.peso)}
                      {ajustado ? ` · ajustado ${pct(det.pesoAjustado)}` : ''}
                    </div>
                    {r?.aclaracion && <span className={s.aclaracion}>{r.aclaracion}</span>}
                  </div>
                  <div className={s.criterioValor}>
                    <span className={s.pasos} role="img" aria-label={nivel ? `${nivel.valor} de ${max}` : esNa ? 'No aplica' : 'Sin calificar'}>
                      {Array.from({ length: max }, (_, i) => (
                        <span key={i} className={s.paso} style={nivel && i < nivel.valor ? { background: colorNivel(nivel.valor, max) } : undefined} />
                      ))}
                    </span>
                    <span className={s.nivel}>
                      {/* Solo el nombre corto del nivel ("4 · Bueno"); la descripcion completa va en el tooltip. */}
                      {esNa ? <Badge variant="warning">No aplica</Badge> : nivel ? (nivel.texto === String(nivel.valor) ? `${nivel.valor} de ${max}` : <span title={nivel.texto}>{`${nivel.valor} · ${nivel.texto.split(/[:.(]/)[0].trim()}`}</span>) : '—'}
                    </span>
                    <span className={s.puntos}>{esNa ? 'N/A' : det?.pesoAjustado ? `${puntaje(det.puntos)} de ${puntaje(det.pesoAjustado * 500)}` : '—'}</span>
                  </div>
                </div>
              );
            })
          )}
          {e.origen === 'IMPORT_EXCEL' && (
            <div className={s.bloque}>
              <p className={s.nota}>
                Importada del informe mensual: el puntaje es el del informe (sus seis criterios y pesos); el criterio “Documentación del sistema de calidad” no se califica allí.
                {e.puntajeArchivo !== null && ` Total en el archivo: ${puntaje(e.puntajeArchivo)}.`}
              </p>
            </div>
          )}
          <div className={s.bloque}>
            <div className={s.etiqueta}>Observaciones</div>
            <p className={s.texto}>{e.observaciones || 'Sin observaciones registradas.'}</p>
          </div>
          {e.justificacion && (
            <div className={s.bloque}>
              <div className={s.etiqueta}>Justificación</div>
              <p className={s.texto}>{e.justificacion}</p>
            </div>
          )}
          {e.fortalezas && (
            <div className={s.bloque}>
              <div className={s.etiqueta}>Fortalezas</div>
              <p className={s.texto}>{e.fortalezas}</p>
            </div>
          )}
          {e.oportunidades && (
            <div className={s.bloque}>
              <div className={s.etiqueta}>Oportunidades de mejora</div>
              <p className={s.texto}>{e.oportunidades}</p>
            </div>
          )}
        </section>

        <aside className={p.lateral}>
          <section className={`${p.card} ${s.puntajeCard}`}>
            <div className={s.puntajeCabeza}>
              <span>Puntaje</span>
              {tienePuntaje && <Pildora banda={e.banda} />}
            </div>
            <div className={s.puntajeNumero}>
              <strong>{tienePuntaje ? puntaje(e.puntaje) : '—'}</strong>
              <span>de 500</span>
            </div>
            <div className={s.medidor}>
              <span style={{ width: `${tienePuntaje ? Math.min(100, (Number(e.puntaje) / 500) * 100) : 0}%`, background: e.banda?.color ?? 'var(--color-ink)' }} />
              <span className={s.minimo} style={{ left: `${(minimo / 500) * 100}%` }} title={`Mínimo ${minimo}`} />
            </div>
            <div className={s.nota}>
              {!tienePuntaje
                ? `Mínimo requerido: ${minimo} de 500`
                : diferencia === 0
                  ? `Justo en el mínimo (${minimo})`
                  : `${pts(diferencia)} puntos ${diferencia < 0 ? 'por debajo' : 'por encima'} del mínimo (${minimo})`}
            </div>
            {e.previa && (
              <div className={s.comparacion}>
                <strong>
                  {variacion === null
                    ? `Calificación anterior${e.frente ? ' en este frente' : ''}`
                    : Math.abs(variacion) < 0.05
                      ? 'Igual que la vez anterior'
                      : `${pts(variacion)} puntos ${variacion > 0 ? 'más' : 'menos'} que la vez anterior`}
                </strong>
                <Link to={`/evaluaciones/${e.previa.id}`} className={s.subLink}>
                  {e.previa.consecutivo}
                </Link>{' '}
                · {fechaLarga(e.previa.fecha)} · {puntaje(e.previa.puntaje)} puntos
              </div>
            )}
          </section>

          <section className={`${p.card} ${s.datosCard}`}>
            <h2 className={p.cardTitle}>Datos</h2>
            <dl className={p.datosLista}>
              <Dato k="Frente">{frente ? <span title={e.frente?.proyecto ?? undefined}>{frente}</span> : null}</Dato>
              <Dato k="Etapa">{e.etapa}</Dato>
              {e.tipo !== 'EI' && <Dato k="Estado en obra">{ESTADOS_OBRA[e.estadoObra]}</Dato>}
              <Dato k="Evaluador">
                {e.evaluadorNombre ? (
                  <>
                    {e.evaluadorNombre}
                    {e.evaluadorCedula && <small>C.C. {e.evaluadorCedula}</small>}
                  </>
                ) : null}
              </Dato>
              <Dato k="Fecha">{fechaLarga(e.fecha, { conAnio: true })}</Dato>
              <Dato k="Formato">{e.formato ? <span title={e.formato.codigo ?? undefined}>{`${e.formato.nombre} v${e.formato.version}`}</span> : null}</Dato>
            </dl>
            {/* Lo que no está en el mockup queda plegado (antes iba en la rejilla de "Datos generales"). */}
            <details className={s.masDatos}>
              <summary>Más datos</summary>
              <dl className={p.datosLista}>
                <Dato k="NIT">{e.tercero ? <Link to={`/terceros/${e.tercero.id}`} className={p.link}>{nit(e.nit)}</Link> : nit(e.nit)}</Dato>
                <Dato k="Solicitud">{e.solicitud ? <Link to={`/solicitudes/${e.solicitud.id}`} className={p.link}>{e.solicitud.consecutivo}</Link> : null}</Dato>
                <Dato k="Código de obra">{e.codigoObra}</Dato>
                <Dato k="Especialidad">{e.especialidad ? `${e.especialidad.nombre}` : null}</Dato>
                <Dato k="Área solicitante">{e.area?.nombre}</Dato>
                <Dato k="Representante">{e.representante}</Dato>
                <Dato k="Contacto">{[e.celular, e.correo].filter(Boolean).join(' · ') || null}</Dato>
                <Dato k="Registrada por">{e.creador?.nombre}</Dato>
                <Dato k="Origen">{ORIGENES[e.origen]}</Dato>
              </dl>
            </details>
          </section>

          <section className={p.card}>
            <h2 className={p.cardTitle}>Historial</h2>
            <ol className={s.historial}>
              {e.historial.map((h) => (
                <li key={h.id}>
                  <span className={s.punto} style={COLOR_ACCION[h.accion] ? { background: COLOR_ACCION[h.accion] } : undefined} aria-hidden="true" />
                  <span>
                    <strong>{ACCIONES[h.accion] ?? h.accion}</strong> por {h.usuario}
                    <span className={s.fechaHist}>
                      {fechaLarga(diaLocal(h.fecha), { conAnio: true })} · {hora(h.fecha)}
                    </span>
                    {h.detalle?.motivo && <span className={s.aclaracion}>Motivo: {h.detalle.motivo}</span>}
                    {h.detalle?.cambios && <span className={s.aclaracion}>Cambió: {Object.keys(h.detalle.cambios).map((k) => CAMPOS[k] ?? k).join(', ')}</span>}
                    {h.detalle?.detalle && <span className={s.aclaracion}>{h.detalle.detalle}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>

      <CorregirImportadaModal
        evaluacion={e}
        abierto={dialogo === 'corregir'}
        onCerrar={() => setDialogo(null)}
        onGuardado={() => {
          setDialogo(null);
          recargar();
        }}
      />
      <Modal
        open={Boolean(dialogo) && dialogo !== 'corregir'}
        onClose={() => {
          setDialogo(null);
          setErrorAccion(null);
        }}
        title={dialogo === 'anular' ? 'Anular evaluación' : dialogo === 'reabrir' ? 'Reabrir evaluación' : 'Eliminar evaluación'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialogo(null)} disabled={trabajando}>
              Cancelar
            </Button>
            <Button variant={dialogo === 'reabrir' ? 'primary' : 'danger'} onClick={ejecutar} disabled={trabajando || (dialogo !== 'eliminar' && motivo.trim().length < 5)}>
              {dialogo === 'anular' ? 'Anular' : dialogo === 'reabrir' ? 'Reabrir y editar' : 'Eliminar definitivamente'}
            </Button>
          </>
        }
      >
        {dialogo === 'eliminar' ? (
          <p>Se borrará {e.estado === 'BORRADOR' ? 'el borrador' : 'la evaluación anulada'} y su historial. No se puede deshacer.</p>
        ) : (
          <>
            <p className={p.muted}>
              {dialogo === 'anular'
                ? 'La evaluación deja de contar en el cuadro, el tablero y las alertas, pero se conserva con su consecutivo.'
                : 'La evaluación vuelve a borrador (conserva su consecutivo) para cambiar los datos protegidos y las calificaciones. Queda en el historial.'}
            </p>
            <Field label="Motivo" required>
              {(a) => <Textarea {...a} rows={3} value={motivo} onChange={(ev) => setMotivo(ev.target.value)} maxLength={500} />}
            </Field>
          </>
        )}
        {errorAccion && <div className={p.error}>{errorAccion}</div>}
      </Modal>
    </div>
  );
}
