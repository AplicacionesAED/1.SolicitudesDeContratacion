// Registrar (o editar) una evaluacion EI, ES o EF. En Contratación (unificación 2026-12-02) se evalúa a un TERCERO y, si aplica, sobre
// la SOLICITUD completada que es su contrato (la solicitud trae el tercero y, si tiene un solo frente, el frente).
// El puntaje se calcula en vivo con la misma formula del backend (que recalcula al
// guardar). Un borrador se guarda incompleto; "Finalizar" valida todo y asigna el consecutivo oficial. Una evaluacion finalizada solo
// deja corregir los campos no protegidos.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Info } from 'lucide-react';
import { evaluacionesApi, formatosApi, parametrosApi } from '../../api/evaluaciones.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Select, Textarea, TextInput } from '../../components/ui/Field.jsx';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { BandaBadge } from './comunes/dominio.jsx';
import { Combobox } from '../../components/ui/Combobox.jsx';
import { EspecialidadSelect, FrenteSelect } from './comunes/selectores.jsx';
import { useOpciones } from './comunes/hooks.js';
import { calcularPuntaje, bandaDe, ESCALAS } from './comunes/puntaje.js';
import { fechaLarga, hoyISO, mensajeError, nit as fmtNit, nombrePropio, puntaje as fmtPuntaje, TIPOS, ESTADOS_OBRA } from './comunes/formato.js';
import { usuarioTienePermiso } from '../../utils/permisos.js';
import { CriterioCard, partirNivel } from './CriterioCard.jsx';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado, useConfirmar } from '../../components/estados/index.js';
import p from '../../components/ui/Pagina.module.css';
import s from './EvaluacionForm.module.css';

const REGEX_CODIGO_OBRA = /^[A-Z]E\d-\d{3}$/;

const DESCRIPCION_TIPO = {
  EI: 'Antes de contratar: referencias, finanzas, ARL, siniestros y sostenibilidad.',
  ES: 'Durante la obra: calidad, cronograma, seguridad, ambiental y documentación.',
  EF: 'Al cerrar el contrato: calidad, tiempos, SST y trabajo colaborativo.',
};

const NOMBRE_CORTO_TIPO = { EI: 'Inicial', ES: 'Seguimiento', EF: 'Final' };

// Subtitulo segun la escala de los criterios: "Califica cada criterio de 1 a 5. El puntaje se calcula solo."
function textoEscala(criterios) {
  const escalas = new Set(criterios.map((c) => c.escala));
  const niveles = escalas.size === 1 ? ESCALAS[[...escalas][0]]?.niveles.map((n) => n.valor) : null;
  const rango = niveles?.length ? ` de ${Math.min(...niveles)} a ${Math.max(...niveles)}` : '';
  return `Califica cada criterio${rango}. El puntaje se calcula solo.`;
}

// Leyenda al pie de los criterios, una por escala usada ("1 Crítico 2 Deficiente …"); solo los niveles con nombre.
function leyendas(criterios) {
  const escalas = [...new Set(criterios.filter((c) => !c.niveles?.length).map((c) => c.escala))];
  return escalas
    .map((e) =>
      [...(ESCALAS[e]?.niveles ?? [])]
        .sort((a, b) => a.valor - b.valor)
        .map((n) => ({ valor: n.valor, corto: partirNivel(n.texto).corto }))
        .filter((n) => n.corto),
    )
    .filter((l) => l.length);
}

const iniciales = (nombre) =>
  String(nombre ?? '')
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || '?';

function EstadoObra({ valor, onChange }) {
  return (
    <fieldset className={s.radios}>
      <legend>Estado del contratista en obra</legend>
      <div className={s.segmentos}>
        {Object.entries(ESTADOS_OBRA).map(([v, t]) => (
          <label key={v} className={`${s.segmento} ${valor === v ? s.segmentoActivo : ''}`}>
            <input type="radio" name="estadoObra" value={v} checked={valor === v} onChange={() => onChange(v)} />
            {t}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
const VACIO = {
  solicitudId: null,
  terceroId: null,
  contratista: '',
  nit: '',
  representante: '',
  direccion: '',
  celular: '',
  correo: '',
  especialidadId: null,
  areaId: null,
  frenteId: null,
  frenteTexto: '',
  etapa: '',
  codigoObra: '',
  estadoObra: 'ACTIVO',
  fecha: hoyISO(),
  evaluadorNombre: '',
  observaciones: '',
  fortalezas: '',
  oportunidades: '',
  respuestas: {},
};

const valores = (respuestas) => Object.fromEntries(Object.entries(respuestas).map(([k, v]) => [k, v?.valor ?? null]));

const etapaDe = (frente) => (frente?.etapa != null ? `E${frente.etapa}` : null);

// Desde un tercero: razón social, NIT y, si no hay, la primera de sus especialidades. Si la solicitud elegida es de otro tercero, se quita.
function desdeTercero(form, t, opciones) {
  if (!t) return { ...form, terceroId: null, contratista: '', nit: '' };
  const solicitud = opciones.solicitudes.find((x) => x.id === form.solicitudId);
  return {
    ...form,
    terceroId: t.id,
    solicitudId: solicitud && solicitud.terceroId !== t.id ? null : form.solicitudId,
    contratista: t.razonSocial,
    nit: t.nit ?? '',
    especialidadId: form.especialidadId ?? t.especialidadIds?.[0] ?? null,
  };
}

// Desde una solicitud completada: su tercero y, si tiene un solo frente, el frente con su etapa y código de obra.
function desdeSolicitud(form, sol, opciones) {
  if (!sol) return { ...form, solicitudId: null };
  const tercero = opciones.terceros.find((t) => t.id === sol.terceroId);
  const base = tercero ? desdeTercero({ ...form, solicitudId: sol.id }, tercero, opciones) : { ...form, solicitudId: sol.id };
  const frente = sol.frentesIds.length === 1 ? opciones.frentes.find((f) => f.id === sol.frentesIds[0]) : null;
  return { ...base, solicitudId: sol.id, ...(frente ? { frenteId: frente.id, etapa: etapaDe(frente) ?? base.etapa, codigoObra: frente.codigo ?? base.codigoObra } : {}) };
}

function desdeEvaluacion(e) {
  const respuestas = {};
  for (const [k, v] of Object.entries(e.respuestas ?? {})) respuestas[k] = { valor: v?.valor ?? null, aclaracion: v?.aclaracion ?? '' };
  return {
    solicitudId: e.solicitud?.id ?? null,
    terceroId: e.tercero?.id ?? null,
    contratista: e.contratista ?? '',
    nit: e.nit ?? '',
    representante: e.representante ?? '',
    direccion: e.direccion ?? '',
    celular: e.celular ?? '',
    correo: e.correo ?? '',
    especialidadId: e.especialidad?.id ?? null,
    areaId: e.area?.id ?? null,
    frenteId: e.frente?.id ?? null,
    frenteTexto: e.frenteTexto ?? '',
    etapa: e.etapa ?? '',
    codigoObra: e.codigoObra ?? '',
    estadoObra: e.estadoObra ?? 'ACTIVO',
    // Un borrador nuevo toma la fecha del dia en que se finalice; una reabierta conserva la suya.
    fecha: e.consecutivo ? e.fecha : hoyISO(),
    evaluadorNombre: e.evaluadorNombre ?? '',
    observaciones: e.observaciones ?? '',
    fortalezas: e.fortalezas ?? '',
    oportunidades: e.oportunidades ?? '',
    respuestas,
  };
}

export default function EvaluacionFormPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const opciones = useOpciones();
  const confirmar = useConfirmar();
  const [tipo, setTipo] = useState(['EI', 'ES', 'EF'].includes(params.get('tipo')) ? params.get('tipo') : 'ES');
  const [formatos, setFormatos] = useState(null);
  const [evaluacion, setEvaluacion] = useState(null);
  const [form, setForm] = useState({ ...VACIO, evaluadorNombre: usuario?.nombre ?? '' });
  const [cortes, setCortes] = useState(undefined);
  const [previa, setPrevia] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  // Fallo al cargar la evaluación que se edita: 404 = no existe; cualquier otro = error con Reintentar.
  const [errorCarga, setErrorCarga] = useState(null);
  const [intentoFinalizar, setIntentoFinalizar] = useState(false);
  const [editandoDatos, setEditandoDatos] = useState(false);

  const finalizada = evaluacion?.estado === 'FINALIZADA';
  const formato = evaluacion?.formato ?? formatos?.find((f) => f.tipo === tipo) ?? null;
  const criterios = formato?.criterios ?? [];

  // Carga: formatos vigentes, parametros (bandas) y, si es edicion, la evaluacion.
  useEffect(() => {
    formatosApi.vigentes().then((r) => setFormatos(r.data));
    parametrosApi.ver().then((r) => setCortes(r.data.bandas));
    if (id) cargarEvaluacion();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  function cargarEvaluacion() {
    setErrorCarga(null);
    evaluacionesApi.detalle(id).then((r) => {
      setEvaluacion(r.data);
      setTipo(r.data.tipo);
      setForm(desdeEvaluacion(r.data));
    }).catch((e) => setErrorCarga(e));
  }

  // ?solicitudId= o ?terceroId= precargan la evaluación (desde el detalle de la solicitud o la ficha del tercero), cuando ya están las opciones.
  useEffect(() => {
    if (id || !opciones.terceros.length) return;
    const solicitud = opciones.solicitudes.find((x) => x.id === Number(params.get('solicitudId')));
    const tercero = opciones.terceros.find((t) => t.id === Number(params.get('terceroId')));
    if (solicitud) setForm((f) => (f.solicitudId ? f : desdeSolicitud(f, solicitud, opciones)));
    else if (tercero) setForm((f) => (f.terceroId ? f : desdeTercero(f, tercero, opciones)));
  }, [id, opciones]); // eslint-disable-line react-hooks/exhaustive-deps

  const calculo = useMemo(() => calcularPuntaje(criterios, valores(form.respuestas)), [criterios, form.respuestas]);
  // Sin ningun criterio calificado no hay banda que mostrar (0 no es "critico", es "sin calificar").
  const sinRespuestas = calculo.faltantes.length === criterios.length || calculo.sinCriteriosAplicables;
  const banda = sinRespuestas ? null : bandaDe(calculo.total, cortes);
  const frente = opciones.frentes.find((f) => f.id === form.frenteId) ?? null;
  const solicitud = opciones.solicitudes.find((x) => x.id === form.solicitudId) ?? null;
  // Con tercero elegido los datos se ven como una tarjeta resumen; los campos se abren con "Cambiar" ("Editar datos" en una finalizada) o si falta algo
  // obligatorio (tercero, frente en ES/EF).
  const faltaDatoObligatorio = !form.terceroId || (tipo !== 'EI' && !form.frenteId && !form.frenteTexto);
  const mostrarCampos = editandoDatos || !form.terceroId || faltaDatoObligatorio;

  // Aviso de calificacion previa: mismo tercero en el mismo frente.
  useEffect(() => {
    if (!form.terceroId) return setPrevia(null);
    const t = setTimeout(() => {
      evaluacionesApi
        .previa({ terceroId: form.terceroId, frenteId: form.frenteId ?? undefined, fecha: form.fecha, excluirId: id })
        .then((r) => setPrevia(r.data))
        .catch(() => setPrevia(null));
    }, 400);
    return () => clearTimeout(t);
  }, [form.terceroId, form.frenteId, form.fecha, id]);

  const cambiar = (campo) => (valor) => setForm((f) => ({ ...f, [campo]: valor }));
  const cambiarInput = (campo) => (e) => cambiar(campo)(e.target.value);
  const responder = (criterioId, cambios) => setForm((f) => ({ ...f, respuestas: { ...f.respuestas, [criterioId]: { valor: null, aclaracion: '', ...f.respuestas[criterioId], ...cambios } } }));

  function elegirFrente(frenteId) {
    const fr = opciones.frentes.find((f) => f.id === frenteId);
    setForm((f) => ({ ...f, frenteId, etapa: etapaDe(fr) ?? f.etapa, codigoObra: fr?.codigo ?? f.codigoObra }));
  }

  // Lo mismo que valida el backend para finalizar (para avisar antes de enviar).
  const faltantes = [];
  if (!form.terceroId) faltantes.push('Tercero evaluado');
  if (tipo !== 'EI' && !form.estadoObra) faltantes.push('Estado del contratista en obra');
  if (tipo !== 'EI' && !form.frenteId && !form.frenteTexto.trim()) faltantes.push('Frente de trabajo');
  if (calculo.faltantes.length) faltantes.push(`${calculo.faltantes.length} criterio(s) sin calificar`);
  if (form.codigoObra && !REGEX_CODIGO_OBRA.test(form.codigoObra.toUpperCase())) faltantes.push('Código de obra con formato BE1-001');

  function payload() {
    const base = {
      representante: form.representante || null,
      direccion: form.direccion || null,
      celular: form.celular || null,
      correo: form.correo || null,
      especialidadId: form.especialidadId,
      areaId: form.areaId,
      frenteId: form.frenteId,
      frenteTexto: form.frenteTexto || null,
      etapa: form.etapa || null,
      codigoObra: form.codigoObra ? form.codigoObra.toUpperCase() : null,
      estadoObra: tipo === 'EI' ? null : form.estadoObra,
      observaciones: form.observaciones || null,
      fortalezas: tipo === 'EF' ? form.fortalezas || null : null,
      oportunidades: tipo === 'EF' ? form.oportunidades || null : null,
    };
    if (finalizada) return base;
    return {
      ...base,
      solicitudId: form.solicitudId,
      terceroId: form.terceroId,
      respuestas: Object.fromEntries(Object.entries(form.respuestas).map(([k, v]) => [k, { valor: v.valor, aclaracion: v.aclaracion || null }])),
    };
  }

  async function guardar(finalizar) {
    setError(null);
    if (finalizar) {
      setIntentoFinalizar(true);
      if (faltantes.length) {
        setError(`Para finalizar falta: ${faltantes.join('; ')}`);
        return;
      }
    } else if (!form.terceroId) {
      setError('Elige el tercero que se evalúa para guardar el borrador');
      return;
    }
    setGuardando(true);
    try {
      const datos = { ...payload(), ...(finalizada ? {} : { finalizar }) };
      const r = id ? await evaluacionesApi.actualizar(id, datos) : await evaluacionesApi.crear({ ...datos, tipo, formatoVersionId: formato?.id });
      navigate(`/evaluaciones/${r.data.id}`, { replace: true, state: { aviso: finalizar ? `Evaluación finalizada: ${r.data.consecutivo}` : finalizada ? 'Cambios guardados' : 'Borrador guardado' } });
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardando(false);
    }
  }

  if (id && !evaluacion && errorCarga) {
    if (errorCarga.status === 404 || errorCarga.status === 400) {
      return <RegistroNoEncontrado titulo="Esta evaluación no existe o fue eliminada" texto="Revisa el número o búscala en la lista." volverA="/evaluaciones" textoVolver="Volver a evaluaciones" />;
    }
    return <div className={p.page}><ErrorCarga titulo="No se pudo cargar la evaluación." mensaje={errorCarga.message} onReintentar={cargarEvaluacion} /></div>;
  }
  if (id && !evaluacion) return <CargaDetalle />;
  if (evaluacion?.estado === 'ANULADA') return <div className={p.page}><div className={p.error}>La evaluación está anulada y no se puede editar.</div></div>;
  const soloLectura = finalizada; // campos protegidos
  if (finalizada && !usuarioTienePermiso(usuario, 'editar_evaluaciones')) {
    return (
      <div className={p.page}>
        <div className={p.error}>La evaluación está finalizada. Solo quien tiene el permiso “Editar evaluaciones finalizadas” puede corregirla.</div>
      </div>
    );
  }
  const minimo = formato?.puntajeMinimo ?? 251;
  const calificados = criterios.length - calculo.faltantes.length;
  const tipoFijo = Boolean(id) || ['EI', 'ES', 'EF'].includes(params.get('tipo'));
  const empresaElegida = Boolean(form.terceroId);
  // "SOL-D-CON-… · objeto · BE3-111 KALIZA 1 · etapa E3" (o el NIT si no hay solicitud).
  const lineaEmpresa = [
    solicitud ? solicitud.consecutivo : `NIT ${fmtNit(form.nit)}`,
    solicitud?.objeto,
    frente ? [frente.codigo, frente.nombre].filter(Boolean).join(' ') : form.frenteTexto,
    form.etapa ? `etapa ${form.etapa}` : null,
    tipo !== 'EI' && form.estadoObra !== 'ACTIVO' ? `contratista ${ESTADOS_OBRA[form.estadoObra]?.toLowerCase()}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className={p.page}>
      <div className={p.header}>
        <div className={p.headerText}>
          <BackLink to={id ? `/evaluaciones/${id}` : '/evaluaciones'}>{id ? 'Volver a la evaluación' : 'Evaluaciones'}</BackLink>
          <h1 className={p.title}>
            {TIPOS[tipo]?.nombre ?? 'Nueva evaluación'}
            {evaluacion?.consecutivo && <span className={s.consecutivo}>{evaluacion.consecutivo}</span>}
          </h1>
          <p className={p.subtitle}>
            {finalizada
              ? 'Corrección de una evaluación finalizada. Los datos protegidos (tercero, solicitud, fecha, evaluador y calificaciones) no se pueden cambiar sin reabrir la evaluación.'
              : `${id ? 'Borrador. ' : ''}${textoEscala(criterios)}`}
          </p>
        </div>
        {!tipoFijo && (
          <div className={s.tipos} role="radiogroup" aria-label="Tipo de evaluación">
            {['EI', 'ES', 'EF'].map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={tipo === t}
                className={`${s.tipo} ${tipo === t ? s.tipoActivo : ''}`}
                title={`${TIPOS[t].nombre}: ${DESCRIPCION_TIPO[t]}`}
                onClick={async () => {
                  if (t === tipo) return;
                  if (Object.keys(form.respuestas).length && !(await confirmar({ titulo: '¿Cambiar el tipo de evaluación?', texto: 'Se borran las calificaciones que ya pusiste.', boton: 'Cambiar tipo' }))) return;
                  setTipo(t);
                  setForm((f) => ({ ...f, respuestas: {} }));
                }}
              >
                {NOMBRE_CORTO_TIPO[t]}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={p.dosColumnas}>
        <div className={s.columna}>
          {!mostrarCampos && (
            <section className={s.empresa}>
              <span className={`${p.avatar} ${s.avatar}`} aria-hidden="true">
                {iniciales(form.contratista)}
              </span>
              <div className={s.empresaTexto}>
                <strong>{nombrePropio(form.contratista)}</strong>
                <span>{lineaEmpresa}</span>
              </div>
              <Button variant="secondary" onClick={() => setEditandoDatos(true)}>
                {soloLectura ? 'Editar datos' : 'Cambiar'}
              </Button>
            </section>
          )}
          {mostrarCampos && (
          <>
          <section className={p.card}>
            <div className={p.cardHeader}>
              <h2 className={p.cardTitle}>Contratista</h2>
              {editandoDatos && empresaElegida && (
                <Button variant="secondary" onClick={() => setEditandoDatos(false)}>
                  Listo
                </Button>
              )}
            </div>
            <div className={p.formRow}>
              <Field label={tipo === 'EI' ? 'Solicitud (opcional)' : 'Solicitud (contrato)'}>
                {(a) => (
                  <Combobox
                    id={a.id}
                    options={opciones.solicitudes
                      .filter((x) => !form.terceroId || x.terceroId === form.terceroId || x.id === form.solicitudId)
                      .map((x) => ({ value: x.id, label: `${x.consecutivo}${x.objeto ? ` · ${x.objeto}` : ''}` }))}
                    value={form.solicitudId ?? ''}
                    disabled={soloLectura}
                    onChange={(v) => setForm((f) => desdeSolicitud(f, opciones.solicitudes.find((x) => x.id === Number(v)), opciones))}
                    placeholder="Buscar por consecutivo u objeto…"
                    emptyMessage="Sin contratos completados que coincidan."
                  />
                )}
              </Field>
              <Field label="Tercero" required error={intentoFinalizar && !form.terceroId ? 'Obligatorio' : null}>
                {(a) => (
                  <Combobox
                    id={a.id}
                    options={opciones.terceros.map((t) => ({ value: t.id, label: `${t.razonSocial}${t.nit ? ` · NIT ${fmtNit(t.nit)}` : ''}` }))}
                    value={form.terceroId ?? ''}
                    disabled={soloLectura}
                    invalid={intentoFinalizar && !form.terceroId}
                    onChange={(v) => setForm((f) => desdeTercero(f, opciones.terceros.find((t) => t.id === Number(v)), opciones))}
                    placeholder="Buscar por razón social o NIT…"
                    emptyMessage="Sin terceros que coincidan."
                  />
                )}
              </Field>
            </div>
            <p className={s.ayuda}>La solicitud completada trae su contratista y, si tiene un solo frente, el frente. Los datos de contacto se copian de la ficha del tercero.</p>
            <details className={s.plegable} open={Boolean(form.representante || form.direccion || form.celular || form.correo) || undefined}>
              <summary>Contacto del tercero</summary>
              <div className={p.formRow}>
                <Field label="Representante">{(a) => <TextInput {...a} value={form.representante} onChange={cambiarInput('representante')} maxLength={200} />}</Field>
                <Field label="Dirección">{(a) => <TextInput {...a} value={form.direccion} onChange={cambiarInput('direccion')} maxLength={255} />}</Field>
              </div>
              <div className={p.formRow}>
                <Field label="Celular">{(a) => <TextInput {...a} value={form.celular} onChange={cambiarInput('celular')} maxLength={60} />}</Field>
                <Field label="Correo">{(a) => <TextInput {...a} type="email" value={form.correo} onChange={cambiarInput('correo')} maxLength={255} />}</Field>
              </div>
            </details>
          </section>

          <section className={p.card}>
            <h2 className={p.cardTitle}>Datos de la obra</h2>
            <div className={p.formRow}>
              <Field label="Frente de trabajo" required={tipo !== 'EI'} helper={frente ? [frente.proyecto, etapaDe(frente)].filter(Boolean).join(' · ') : null} error={intentoFinalizar && tipo !== 'EI' && !form.frenteId && !form.frenteTexto ? 'Obligatorio' : null}>
                {(a) => <FrenteSelect {...a} frentes={opciones.frentes} value={form.frenteId} onChange={elegirFrente} vacio="Elige un frente…" />}
              </Field>
              {/* Etapa de una lista (revisión de OpenProject, HU-14: valores válidos); un valor viejo fuera de la lista se conserva. */}
              <Field label="Etapa">
                {(a) => (
                  <Select {...a} value={form.etapa} onChange={cambiarInput('etapa')}>
                    <option value="">Sin etapa</option>
                    {[...Array.from({ length: 10 }, (_, i) => `E${i}`), ...(form.etapa && !/^E\d$/.test(form.etapa) ? [form.etapa] : [])].map((et) => (
                      <option key={et} value={et}>
                        {et.replace(/^E(\d+)$/, 'Etapa $1')}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Código de obra" error={form.codigoObra && !REGEX_CODIGO_OBRA.test(form.codigoObra.toUpperCase()) ? 'Formato BE1-001' : null}>
                {(a) => <TextInput {...a} value={form.codigoObra} onChange={(e) => cambiar('codigoObra')(e.target.value.toUpperCase())} maxLength={8} placeholder="BE1-001" />}
              </Field>
            </div>
            {!form.frenteId && form.frenteTexto && <p className={s.ayuda}>Frente según el archivo importado: “{form.frenteTexto}”. Elige el frente para que quede ligado a su código de obra.</p>}
            <div className={p.formRow}>
              <Field label="Especialidad">{(a) => <EspecialidadSelect {...a} especialidades={opciones.especialidades} value={form.especialidadId} onChange={cambiar('especialidadId')} />}</Field>
              <Field label="Área solicitante">
                {(a) => (
                  <Select {...a} value={form.areaId ?? ''} onChange={(e) => cambiar('areaId')(e.target.value ? Number(e.target.value) : null)}>
                    <option value="">Sin área</option>
                    {opciones.areas.map((ar) => (
                      <option key={ar.id} value={ar.id}>
                        {ar.nombre}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>
            {tipo !== 'EI' && <EstadoObra valor={form.estadoObra} onChange={cambiar('estadoObra')} />}
          </section>
          </>
          )}

          <section className={s.criteriosCard}>
            <div className={s.criteriosCabeza}>
              <h2 className={p.cardTitle}>Criterios</h2>
              <span className={s.avanceTexto}>
                {calificados} de {criterios.length} criterios calificados
              </span>
            </div>
            <ol className={s.criterios}>
              {criterios.map((c) => (
                <CriterioCard
                  key={c.id}
                  criterio={c}
                  respuesta={form.respuestas[c.id]}
                  detalle={calculo.detalle.find((d) => d.id === c.id)}
                  deshabilitado={soloLectura}
                  faltante={intentoFinalizar && (form.respuestas[c.id]?.valor === null || form.respuestas[c.id]?.valor === undefined)}
                  onResponder={(cambios) => responder(c.id, cambios)}
                />
              ))}
            </ol>
            <div className={s.leyenda}>
              {leyendas(criterios).map((niveles, i) => (
                <span key={i} className={s.leyendaEscala}>
                  {niveles.map((n) => (
                    <span key={n.valor}>
                      {n.valor} {n.corto}
                    </span>
                  ))}
                </span>
              ))}
              {formato && (
                <span className={s.formato}>
                  {formato.codigo ?? formato.nombre} · versión {formato.version}
                </span>
              )}
            </div>
          </section>

          {tipo === 'EF' && (
            <section className={p.card}>
              <h2 className={p.cardTitle}>Cierre del contrato</h2>
              <Field label="Fortalezas">{(a) => <Textarea {...a} rows={3} value={form.fortalezas} onChange={cambiarInput('fortalezas')} maxLength={5000} />}</Field>
              <Field label="Oportunidades de mejora">{(a) => <Textarea {...a} rows={3} value={form.oportunidades} onChange={cambiarInput('oportunidades')} maxLength={5000} />}</Field>
            </section>
          )}

          <section className={p.card}>
            <h2 className={p.cardTitle}>Observaciones</h2>
            <Field label="Qué viste en obra">{(a) => <Textarea {...a} rows={3} value={form.observaciones} onChange={cambiarInput('observaciones')} maxLength={5000} placeholder="Opcional" />}</Field>
            <div className={s.firma}>
              <span>
                Evaluador <strong>{form.evaluadorNombre || '—'}</strong>
              </span>
              <span>
                Fecha <strong>{fechaLarga(form.fecha, { conAnio: true })}</strong>
              </span>
              {!finalizada && <span>Se toman solos al finalizar</span>}
            </div>
          </section>
        </div>

        <aside className={`${p.lateral} ${s.resumen}`} aria-label="Resultado">
          <div className={s.puntajeCard}>
            <div className={s.puntajeCabeza}>
              <span>Puntaje</span>
              <BandaBadge banda={banda} />
            </div>
            <div className={s.total}>
              <span className={s.totalNumero}>{sinRespuestas ? '—' : fmtPuntaje(calculo.total)}</span>
              <span>de 500</span>
            </div>
            <div className={s.barra} aria-hidden="true">
              <span style={{ width: `${(calculo.total / 500) * 100}%`, background: banda?.color }} />
              <i style={{ left: `${(minimo / 500) * 100}%` }} title={`Mínimo ${minimo}`} />
            </div>
            <p className={s.nota}>
              Mínimo requerido {minimo} · {calificados} de {criterios.length} criterios calificados
            </p>
            {previa && (
              <div className={s.previa}>
                <strong>La vez anterior{form.frenteId ? ' en este frente' : ''}</strong>
                <span>
                  <Link to={`/evaluaciones/${previa.id}`} className={p.link}>
                    {previa.consecutivo}
                  </Link>{' '}
                  · {TIPOS[previa.tipo]?.corto} · {fechaLarga(previa.fecha)} · {fmtPuntaje(previa.puntaje)} puntos
                </span>
                {calculo.faltantes.length < criterios.length && (
                  <span>
                    Tendencia: {calculo.total - previa.puntaje >= 0 ? '+' : ''}
                    {fmtPuntaje(calculo.total - previa.puntaje)} puntos frente a la anterior
                  </span>
                )}
              </div>
            )}
            {error && <div className={p.error}>{error}</div>}
            {intentoFinalizar && faltantes.length > 0 && !error && (
              <div className={p.warning}>
                <Info size={14} aria-hidden="true" /> Falta: {faltantes.join('; ')}
              </div>
            )}
            {finalizada ? (
              <Button className={s.botonPrincipal} onClick={() => guardar(false)} disabled={guardando}>
                {guardando ? 'Guardando…' : 'Guardar correcciones'}
              </Button>
            ) : (
              <>
                <Button className={s.botonPrincipal} onClick={() => guardar(true)} disabled={guardando || !formato}>
                  {guardando ? 'Guardando…' : 'Finalizar evaluación'}
                </Button>
                <Button className={s.botonSecundario} variant="secondary" onClick={() => guardar(false)} disabled={guardando || !formato}>
                  Guardar borrador
                </Button>
              </>
            )}
            <button type="button" className={s.cancelar} onClick={() => navigate(-1)} disabled={guardando}>
              Cancelar
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
