// Evaluaciones de contratistas: crear, guardar borrador, finalizar, reabrir, anular, eliminar, detalle y listado. Traído de la app
// Evaluaciones (unificación 2026-12-02) con dos cambios de fondo, decididos con el usuario:
// - Se evalúa a un TERCERO de Contratación (`terceroId`, obligatorio en el formulario); sus datos se copian a la evaluación.
// - El contrato es la SOLICITUD completada (`solicitudId`), que aporta el tercero y, si tiene un solo frente, el frente.
const crypto = require('crypto');
const { Op, QueryTypes } = require('sequelize');
const ApiError = require('../../utils/ApiError');
const sequelize = require('../../config/db');
const { Evaluacion, EvaluacionHistorial, EvaluacionFormatoVersion, EvaluacionArea } = require('./evaluacion.model');
const Tercero = require('../tercero/tercero.model');
const Solicitud = require('../solicitud/solicitud.model');
const Frente = require('../frente/frente.model');
const Proyecto = require('../proyecto/proyecto.model');
const Especialidad = require('../especialidad/especialidad.model');
const Usuario = require('../usuario/usuario.model');
const { tienePermiso, getRolesFuncionalidades } = require('../../utils/permisos');
const { calcularPuntaje, valorValido, bandaDe, NA } = require('../../utils/evaluacionPuntaje');
const formatos = require('./evaluacionFormato.service');
const { parametros } = require('./evaluacionCatalogo.service');
const { alertasCriticas, vencimientosEi, estadoVencimiento, promedio } = require('../../utils/evaluacionConsolidado');

// Solicitudes que son un contrato evaluable: completadas y de tipo Contrato u Orden de servicio.
const TIPOS_SOLICITUD_EVALUABLES = ['CONTRATO', 'ORDEN_SERVICIO'];

const INCLUDE = [
  { model: Tercero, as: 'tercero', attributes: ['id', 'razon_social', 'nit'] },
  { model: Solicitud, as: 'solicitud', attributes: ['id', 'consecutivo', 'tipo', 'categoria', 'estado'] },
  { model: Frente, as: 'frente', include: [{ model: Proyecto, as: 'proyecto', attributes: ['id', 'nombre'] }] },
  { model: Especialidad, as: 'especialidad', attributes: ['id', 'nombre'] },
  { model: EvaluacionArea, as: 'area' },
  { model: Usuario, as: 'creador', attributes: ['id', 'nombre', 'email'] },
];

// Campos que se pueden corregir en una evaluación FINALIZADA (con el permiso editar_evaluaciones). Los demás (tipo, fecha, tercero,
// solicitud, evaluador, respuestas y puntaje) están protegidos: para cambiarlos hay que reabrirla, y queda en el historial.
const EDITABLES_FINALIZADA = ['observaciones', 'fortalezas', 'oportunidades', 'justificacion', 'estado_obra', 'especialidad_id', 'area_id', 'frente_id', 'frente_texto', 'etapa', 'codigo_obra', 'representante', 'direccion', 'celular', 'correo'];

// Código de obra del frente: letra del proyecto, E + etapa, guion y 3 dígitos (igual que frentes.codigo).
const REGEX_CODIGO_OBRA = /^[A-Z]E\d-\d{3}$/;

const hoyISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

// NIT sin puntos, espacios ni dígito de verificación: "900.123.456-1" -> "900123456". Así se compara la compañía entre evaluaciones.
function normalizarNit(valor) {
  if (valor === null || valor === undefined) return '';
  const texto = String(valor).trim();
  const base = texto.includes('-') ? texto.slice(0, texto.lastIndexOf('-')) : texto;
  return base.replace(/\D/g, '');
}

// Etapa en un solo formato: "E3", "3", "ETAPA 3" -> "E3".
function normalizarEtapa(valor) {
  const m = /(\d+)/.exec(String(valor ?? ''));
  return m ? `E${Number(m[1])}` : null;
}

async function puede(usuario, slug) {
  const porRol = await getRolesFuncionalidades();
  return tienePermiso(usuario.roles ?? [], usuario.funcionalidades_adicionales ?? [], slug, porRol, usuario.esAdmin);
}

// ── Consecutivo oficial: TIPO-AÑO-NNNN, con el año de la FECHA DE LA EVALUACIÓN. Se asigna al finalizar con un contador atómico
// (INSERT ... ON CONFLICT), así dos personas no obtienen el mismo número. Los borradores llevan uno temporal que la API no muestra.
async function siguienteConsecutivo(tipo, fecha, transaction) {
  const clave = `${tipo}-${String(fecha).slice(0, 4)}`;
  const [fila] = await sequelize.query(
    'INSERT INTO evaluacion_consecutivos (clave, ultimo) VALUES (:clave, 1) ON CONFLICT (clave) DO UPDATE SET ultimo = evaluacion_consecutivos.ultimo + 1 RETURNING ultimo',
    { replacements: { clave }, type: QueryTypes.SELECT, transaction }
  );
  return `${clave}-${String(fila.ultimo).padStart(4, '0')}`;
}
const consecutivoBorrador = () => `BORR-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
const esBorradorTemporal = (c) => String(c).startsWith('BORR-');

function serializar(e, extra = {}) {
  return {
    id: e.id,
    consecutivo: esBorradorTemporal(e.consecutivo) ? null : e.consecutivo,
    tipo: e.tipo,
    estado: e.estado,
    origen: e.origen,
    formatoVersionId: e.formato_version_id,
    tercero: e.tercero ? { id: e.tercero.id, razonSocial: e.tercero.razon_social, nit: e.tercero.nit } : null,
    solicitud: e.solicitud ? { id: e.solicitud.id, consecutivo: e.solicitud.consecutivo, tipo: e.solicitud.tipo, categoria: e.solicitud.categoria } : null,
    contratista: e.contratista,
    nit: e.nit,
    representante: e.representante,
    direccion: e.direccion,
    celular: e.celular,
    correo: e.correo,
    especialidad: e.especialidad ? { id: e.especialidad.id, nombre: e.especialidad.nombre } : null,
    area: e.area ? { id: e.area.id, nombre: e.area.nombre } : null,
    frente: e.frente ? { id: e.frente.id, codigo: e.frente.codigo, nombre: e.frente.nombre, etapa: e.frente.etapa, proyecto: e.frente.proyecto?.nombre ?? null } : null,
    frenteTexto: e.frente_texto,
    etapa: e.etapa,
    codigoObra: e.codigo_obra,
    estadoObra: e.estado_obra,
    fecha: e.fecha,
    evaluadorNombre: e.evaluador_nombre,
    evaluadorCedula: e.evaluador_cedula,
    respuestas: e.respuestas ?? {},
    puntaje: e.puntaje,
    observaciones: e.observaciones,
    fortalezas: e.fortalezas,
    oportunidades: e.oportunidades,
    justificacion: e.justificacion,
    puntajeArchivo: e.puntaje_archivo,
    origenDetalle: e.origen_detalle,
    motivoAnulacion: e.motivo_anulacion,
    finalizadaEn: e.finalizada_en,
    creador: e.creador ? { id: e.creador.id, nombre: e.creador.nombre } : null,
    creadoEn: e.creado_en,
    actualizadoEn: e.actualizado_en,
    ...extra,
  };
}

// Versión "resumida" para los cálculos del cuadro, el tablero y las alertas (ver utils/evaluacionConsolidado.js).
function resumir(e) {
  return {
    id: e.id,
    consecutivo: e.consecutivo,
    tipo: e.tipo,
    fecha: e.fecha,
    puntaje: e.puntaje,
    solicitudId: e.solicitud_id,
    solicitudConsecutivo: e.solicitud?.consecutivo ?? null,
    terceroId: e.tercero_id,
    nit: e.nit,
    contratista: e.tercero?.razon_social ?? e.contratista,
    especialidadId: e.especialidad_id,
    especialidad: e.especialidad?.nombre ?? null,
    frenteId: e.frente_id,
    proyectoId: e.frente?.proyecto_id ?? null,
    frenteCodigo: e.frente?.codigo ?? null,
    frenteNombre: e.frente ? [e.frente.nombre, e.frente.proyecto?.nombre].filter(Boolean).join(' · ') : e.frente_texto,
    etapa: e.etapa,
    codigoObra: e.codigo_obra,
    estadoObra: e.estado_obra,
    evaluadorNombre: e.evaluador_nombre,
    evaluadorCedula: e.evaluador_cedula,
    justificacion: e.justificacion,
    observaciones: e.observaciones,
  };
}

async function finalizadasResumidas(where = {}) {
  const filas = await Evaluacion.findAll({
    where: { ...where, estado: 'FINALIZADA' },
    include: [
      { model: Solicitud, as: 'solicitud', attributes: ['id', 'consecutivo'] },
      { model: Tercero, as: 'tercero', attributes: ['id', 'razon_social'] },
      { model: Frente, as: 'frente', include: [{ model: Proyecto, as: 'proyecto', attributes: ['id', 'nombre'] }] },
      { model: Especialidad, as: 'especialidad', attributes: ['id', 'nombre'] },
    ],
    order: [['fecha', 'ASC'], ['id', 'ASC']],
  });
  return filas.map(resumir);
}

// ── Entrada del formulario → columnas, completando desde la solicitud, el frente y el tercero ──
async function prepararDatos(d, actual = null) {
  const r = {};
  const asignar = (campo, valor) => {
    if (valor !== undefined) r[campo] = valor === '' ? null : valor;
  };
  asignar('representante', d.representante);
  asignar('direccion', d.direccion);
  asignar('celular', d.celular);
  asignar('correo', d.correo);
  asignar('especialidad_id', d.especialidadId);
  asignar('area_id', d.areaId);
  asignar('frente_texto', d.frenteTexto);
  asignar('estado_obra', d.estadoObra);
  // fecha y evaluador no se toman del formulario: ver crear() y actualizar().
  asignar('observaciones', d.observaciones);
  asignar('fortalezas', d.fortalezas);
  asignar('oportunidades', d.oportunidades);
  asignar('justificacion', d.justificacion);
  if (d.etapa !== undefined) r.etapa = d.etapa ? normalizarEtapa(d.etapa) : null;
  if (d.codigoObra !== undefined) {
    const codigo = d.codigoObra ? String(d.codigoObra).trim().toUpperCase() : null;
    if (codigo && !REGEX_CODIGO_OBRA.test(codigo)) throw new ApiError(422, 'El código de obra va como BE3-111: letra del proyecto, E y etapa, guion y 3 dígitos');
    r.codigo_obra = codigo;
  }

  // Solicitud (el contrato): debe estar completada; aporta el tercero y, si tiene un solo frente, el frente.
  if (d.solicitudId !== undefined) {
    r.solicitud_id = d.solicitudId;
    if (d.solicitudId) {
      const s = await Solicitud.findByPk(d.solicitudId, { attributes: ['id', 'estado', 'tipo', 'tercero_id', 'frentes_ids'] });
      if (!s) throw new ApiError(422, 'La solicitud no existe');
      if (s.estado !== 'COMPLETADA' || !TIPOS_SOLICITUD_EVALUABLES.includes(s.tipo)) throw new ApiError(422, 'Solo se evalúa sobre un contrato u orden de servicio completados');
      if (d.terceroId === undefined && s.tercero_id) d.terceroId = s.tercero_id;
      if (d.terceroId && s.tercero_id && Number(d.terceroId) !== s.tercero_id) throw new ApiError(422, 'El tercero no es el contratista de esa solicitud');
      const frentesSolicitud = Array.isArray(s.frentes_ids) ? s.frentes_ids : [];
      if (d.frenteId === undefined && frentesSolicitud.length === 1) d.frenteId = frentesSolicitud[0];
    }
  }
  // Frente: aporta etapa y código de obra si no vienen.
  if (d.frenteId !== undefined) {
    r.frente_id = d.frenteId;
    if (d.frenteId) {
      const f = await Frente.findByPk(d.frenteId);
      if (!f) throw new ApiError(422, 'El frente no existe');
      if (d.etapa === undefined && !r.etapa && f.etapa != null) r.etapa = `E${f.etapa}`;
      if ((d.codigoObra === undefined || !d.codigoObra) && f.codigo) r.codigo_obra = f.codigo;
    }
  }
  // Tercero: su razón social y NIT mandan; los datos de contacto se copian si la evaluación no los tiene.
  if (d.terceroId !== undefined) {
    r.tercero_id = d.terceroId;
    if (d.terceroId) {
      const t = await Tercero.findByPk(d.terceroId);
      if (!t) throw new ApiError(422, 'El tercero no existe');
      r.contratista = t.razon_social;
      r.nit = normalizarNit(t.nit) || null;
      const copias = [
        ['representante', t.representante_legal],
        ['direccion', t.direccion_representante],
        ['celular', t.telefono_contacto || t.telefono_representante],
        ['correo', t.correo_contacto || t.correo_firma],
      ];
      for (const [campo, valor] of copias) if (r[campo] === undefined && !actual?.[campo] && valor) r[campo] = valor;
    }
  }
  return r;
}

// Respuestas válidas para los criterios del formato: { [id]: { valor, aclaracion } }.
function limpiarRespuestas(criterios, respuestas = {}) {
  const limpias = {};
  for (const c of criterios) {
    const r = respuestas[c.id];
    if (!r) continue;
    const valor = r.valor === NA ? NA : r.valor === null || r.valor === undefined || r.valor === '' ? null : Number(r.valor);
    if (valor !== null && !valorValido(c, valor)) throw new ApiError(422, `"${c.nombre}": calificación no válida`);
    limpias[c.id] = { valor, aclaracion: r.aclaracion ? String(r.aclaracion).trim().slice(0, 2000) : null };
  }
  return limpias;
}

const valoresDe = (respuestas) => Object.fromEntries(Object.entries(respuestas).map(([k, v]) => [k, v?.valor ?? null]));

// Validación para FINALIZAR (un borrador se guarda incompleto). Devuelve la lista de faltantes; vacía = se puede finalizar.
function faltantesParaFinalizar(e, criterios) {
  const faltan = [];
  if (!e.tercero_id) faltan.push('Tercero evaluado');
  if (!e.fecha) faltan.push('Fecha de la evaluación');
  else if (e.fecha > hoyISO()) faltan.push('La fecha de la evaluación no puede ser futura');
  if (!e.evaluador_nombre) faltan.push('Nombre del evaluador');
  if (e.tipo !== 'EI' && !e.estado_obra) faltan.push('Estado del contratista en obra');
  if (e.tipo !== 'EI' && !e.frente_id && !e.frente_texto) faltan.push('Frente de trabajo');
  const { faltantes, sinCriteriosAplicables } = calcularPuntaje(criterios, valoresDe(e.respuestas));
  if (faltantes.length) faltan.push(`${faltantes.length} criterio(s) sin calificar (califica o marca "No aplica")`);
  if (!faltantes.length && sinCriteriosAplicables) faltan.push('Al menos un criterio debe aplicar');
  return faltan;
}

async function registrar(evaluacionId, usuario, accion, detalle = {}, transaction) {
  await EvaluacionHistorial.create({ evaluacion_id: evaluacionId, usuario_id: usuario?.id ?? null, usuario_nombre: usuario?.nombre ?? 'Sistema', accion, detalle }, { transaction });
}

async function obtener(id) {
  const e = await Evaluacion.findByPk(id, { include: INCLUDE });
  if (!e) throw new ApiError(404, 'Evaluación no encontrada');
  return e;
}

// Crea una evaluación (formulario). `finalizar` = validar todo y asignar el consecutivo oficial.
async function crear(d, usuario, { finalizar = false } = {}) {
  const formato = d.formatoVersionId ? await formatos.obtener(d.formatoVersionId) : await formatos.vigente(d.tipo);
  if (formato.tipo !== d.tipo) throw new ApiError(422, 'El formato no corresponde al tipo de evaluación');
  const datos = await prepararDatos({ ...d }, null);
  if (!datos.tercero_id) throw new ApiError(422, 'Elige el tercero que se evalúa');
  const respuestas = limpiarRespuestas(formato.criterios, d.respuestas);
  const fila = {
    ...datos,
    tipo: d.tipo,
    // Automáticos: la fecha es la del registro y el evaluador, la persona en sesión.
    fecha: hoyISO(),
    evaluador_nombre: usuario.nombre,
    formato_version_id: formato.id,
    respuestas,
    puntaje: calcularPuntaje(formato.criterios, valoresDe(respuestas)).total,
    estado: 'BORRADOR',
    origen: 'FORMULARIO',
    creado_por: usuario.id,
    actualizado_por: usuario.id,
  };
  if (d.tipo === 'EI') fila.estado_obra = null;
  if (finalizar) {
    const faltan = faltantesParaFinalizar(fila, formato.criterios);
    if (faltan.length) throw new ApiError(422, 'Faltan datos para finalizar la evaluación', { faltantes: faltan });
  }
  const id = await sequelize.transaction(async (transaction) => {
    fila.consecutivo = finalizar ? await siguienteConsecutivo(fila.tipo, fila.fecha, transaction) : consecutivoBorrador();
    if (finalizar) {
      fila.estado = 'FINALIZADA';
      fila.finalizada_en = new Date();
    }
    const e = await Evaluacion.create(fila, { transaction });
    await registrar(e.id, usuario, finalizar ? 'FINALIZAR' : 'CREAR', { puntaje: fila.puntaje }, transaction);
    return e.id;
  });
  return detalle(id);
}

async function actualizar(id, d, usuario, { finalizar = false } = {}) {
  const e = await obtener(id);
  if (e.estado === 'ANULADA') throw new ApiError(409, 'La evaluación está anulada');
  const formato = await formatos.obtener(e.formato_version_id);

  if (e.estado === 'FINALIZADA') {
    if (!(await puede(usuario, 'editar_evaluaciones'))) throw new ApiError(403, 'Solo quien tiene el permiso "Editar evaluaciones finalizadas" puede corregirla');
    const datos = await prepararDatos({ ...d }, e);
    const protegidos = Object.keys(datos).filter((k) => !EDITABLES_FINALIZADA.includes(k) && String(datos[k] ?? '') !== String(e[k] ?? ''));
    if (d.respuestas !== undefined) protegidos.push('respuestas');
    if (protegidos.length) throw new ApiError(409, 'La evaluación está finalizada: esos datos están protegidos. Reábrela para cambiarlos.', { protegidos });
    const cambios = Object.fromEntries(Object.entries(datos).filter(([k, v]) => String(v ?? '') !== String(e[k] ?? '')));
    if (!Object.keys(cambios).length) return detalle(id);
    const antes = Object.fromEntries(Object.keys(cambios).map((k) => [k, { antes: e[k] ?? null, despues: cambios[k] }]));
    await sequelize.transaction(async (transaction) => {
      await e.update({ ...cambios, actualizado_por: usuario.id }, { transaction });
      await registrar(id, usuario, 'EDITAR', { cambios: antes }, transaction);
    });
    return detalle(id);
  }

  // Borrador: todo editable por quien lo creó (o quien puede editar evaluaciones).
  if (!(e.creado_por === usuario.id || (await puede(usuario, 'editar_evaluaciones')))) throw new ApiError(403, 'Solo quien creó el borrador puede editarlo');
  const datos = await prepararDatos({ ...d }, e);
  if (d.terceroId === null) throw new ApiError(422, 'La evaluación necesita un tercero');
  const respuestas = d.respuestas !== undefined ? limpiarRespuestas(formato.criterios, d.respuestas) : e.respuestas;
  const fila = { ...datos, respuestas, puntaje: calcularPuntaje(formato.criterios, valoresDe(respuestas)).total, actualizado_por: usuario.id };
  if (e.tipo === 'EI') fila.estado_obra = null;
  // Al finalizar un borrador nuevo la fecha pasa a ser la del día en que se finaliza (una reabierta conserva la suya).
  if (finalizar && esBorradorTemporal(e.consecutivo)) fila.fecha = hoyISO();
  if (!e.evaluador_nombre) fila.evaluador_nombre = usuario.nombre;
  const final = { ...e.get({ plain: true }), ...fila };
  if (finalizar) {
    const faltan = faltantesParaFinalizar(final, formato.criterios);
    if (faltan.length) throw new ApiError(422, 'Faltan datos para finalizar la evaluación', { faltantes: faltan });
  }
  await sequelize.transaction(async (transaction) => {
    if (finalizar) {
      // Si se reabrió una finalizada conserva su consecutivo; un borrador nuevo recibe el siguiente.
      fila.consecutivo = esBorradorTemporal(e.consecutivo) ? await siguienteConsecutivo(e.tipo, final.fecha, transaction) : e.consecutivo;
      fila.estado = 'FINALIZADA';
      fila.finalizada_en = new Date();
    }
    await e.update(fila, { transaction });
    await registrar(id, usuario, finalizar ? 'FINALIZAR' : 'GUARDAR_BORRADOR', { puntaje: fila.puntaje }, transaction);
  });
  return detalle(id);
}

async function reabrir(id, motivo, usuario) {
  const e = await obtener(id);
  if (e.estado !== 'FINALIZADA') throw new ApiError(409, 'Solo se reabre una evaluación finalizada');
  await sequelize.transaction(async (transaction) => {
    await e.update({ estado: 'BORRADOR', actualizado_por: usuario.id }, { transaction });
    await registrar(id, usuario, 'REABRIR', { motivo }, transaction);
  });
  return detalle(id);
}

async function anular(id, motivo, usuario) {
  const e = await obtener(id);
  if (e.estado === 'ANULADA') throw new ApiError(409, 'La evaluación ya está anulada');
  const estadoAnterior = e.estado;
  await sequelize.transaction(async (transaction) => {
    await e.update({ estado: 'ANULADA', motivo_anulacion: motivo, actualizado_por: usuario.id }, { transaction });
    await registrar(id, usuario, 'ANULAR', { motivo, estadoAnterior }, transaction);
  });
  return detalle(id);
}

// Corregir una evaluación IMPORTADA (revisión de OpenProject, HU-34): el PDF o el archivo pudo leerse mal. No se reabre (no tiene
// las respuestas por criterio, o su puntaje es el del informe), así que se corrigen directo el tercero, el puntaje y la fecha, con
// motivo y el antes/después en el historial. La fecha no puede cambiar de año: el consecutivo TIPO-AÑO-NNNN ya está asignado.
async function corregirImportada(id, d, usuario) {
  const e = await obtener(id);
  if (e.origen === 'FORMULARIO') throw new ApiError(409, 'Solo se corrigen así las evaluaciones importadas: las del formulario se reabren');
  if (e.estado !== 'FINALIZADA') throw new ApiError(409, 'Solo se corrige una evaluación importada finalizada');
  const cambios = {};
  if (d.terceroId !== undefined && d.terceroId !== e.tercero_id) {
    const t = await Tercero.findByPk(d.terceroId);
    if (!t) throw new ApiError(422, 'El tercero no existe');
    Object.assign(cambios, { tercero_id: t.id, contratista: t.razon_social, nit: normalizarNit(t.nit) || null });
  }
  if (d.puntaje !== undefined && Number(d.puntaje) !== Number(e.puntaje)) cambios.puntaje = Math.round(Number(d.puntaje) * 10) / 10;
  if (d.fecha !== undefined && d.fecha !== e.fecha) {
    if (String(d.fecha).slice(0, 4) !== String(e.fecha).slice(0, 4)) throw new ApiError(422, `La fecha debe quedar en ${String(e.fecha).slice(0, 4)}: el consecutivo ${e.consecutivo} ya usa ese año`);
    if (d.fecha > hoyISO()) throw new ApiError(422, 'La fecha de la evaluación no puede ser futura');
    cambios.fecha = d.fecha;
  }
  if (!Object.keys(cambios).length) return detalle(id);
  const antes = Object.fromEntries(Object.keys(cambios).map((k) => [k, { antes: e[k] ?? null, despues: cambios[k] }]));
  await sequelize.transaction(async (transaction) => {
    await e.update({ ...cambios, actualizado_por: usuario.id }, { transaction });
    await registrar(id, usuario, 'CORREGIR', { motivo: d.motivo, cambios: antes }, transaction);
  });
  return detalle(id);
}

// Depuración: un borrador lo borra quien lo creó (o quien anula); una anulada solo quien anula; una finalizada se anula primero.
async function eliminar(id, usuario) {
  const e = await obtener(id);
  if (e.estado === 'FINALIZADA') throw new ApiError(409, 'Una evaluación finalizada no se elimina: anúlala primero');
  const puedeAnular = await puede(usuario, 'anular_evaluaciones');
  if (e.estado === 'BORRADOR' && !(e.creado_por === usuario.id || puedeAnular)) throw new ApiError(403, 'Solo quien creó el borrador puede eliminarlo');
  if (e.estado === 'ANULADA' && !puedeAnular) throw new ApiError(403, 'Solo quien anula evaluaciones puede eliminar una anulada');
  await e.destroy();
}

// Última evaluación FINALIZADA del mismo tercero (o NIT) en el mismo frente, anterior a la fecha (aviso "calificación previa").
async function previa({ terceroId, nit, frenteId, fecha, excluirId }) {
  const empresa = terceroId ? { tercero_id: terceroId } : nit ? { nit: normalizarNit(nit) } : null;
  if (!empresa) return null;
  const where = { ...empresa, estado: 'FINALIZADA', fecha: { [Op.lte]: fecha || hoyISO() } };
  if (frenteId) where.frente_id = frenteId;
  if (excluirId) where.id = { [Op.ne]: excluirId };
  const e = await Evaluacion.findOne({ where, order: [['fecha', 'DESC'], ['id', 'DESC']] });
  if (!e) return null;
  const params = await parametros();
  return { id: e.id, consecutivo: e.consecutivo, tipo: e.tipo, fecha: e.fecha, puntaje: e.puntaje, banda: bandaDe(e.puntaje, params.bandas), evaluador: e.evaluador_nombre };
}

async function detalle(id) {
  const e = await obtener(id);
  const formato = await EvaluacionFormatoVersion.findByPk(e.formato_version_id);
  const historial = await EvaluacionHistorial.findAll({ where: { evaluacion_id: id }, order: [['creado_en', 'DESC']] });
  const params = await parametros();
  const calc = formato ? calcularPuntaje(formato.criterios, valoresDe(e.respuestas ?? {})) : null;
  return serializar(e, {
    formato: formato ? formatos.serializar(formato) : null,
    detallePuntaje: calc?.detalle ?? [],
    banda: bandaDe(e.puntaje, params.bandas),
    previa: await previa({ terceroId: e.tercero_id, nit: e.nit, frenteId: e.frente_id, fecha: e.fecha, excluirId: e.id }),
    historial: historial.map((h) => ({ id: h.id, accion: h.accion, usuario: h.usuario_nombre, detalle: h.detalle, fecha: h.creado_en })),
  });
}

// Opciones para los selectores del formulario y los filtros, en una sola llamada: así quien evalúa no necesita además los permisos
// de Terceros, Especialidades o Frentes. Solicitudes = contratos evaluables (completadas, Contrato u Orden de servicio).
async function opciones() {
  const [terceros, solicitudes, frentes, especialidades, areas] = await Promise.all([
    Tercero.findAll({ attributes: ['id', 'razon_social', 'nit'], include: [{ model: Especialidad, as: 'especialidades', attributes: ['id'], through: { attributes: [] } }], order: [['razon_social', 'ASC']] }),
    Solicitud.findAll({
      where: { estado: 'COMPLETADA', tipo: TIPOS_SOLICITUD_EVALUABLES },
      attributes: ['id', 'consecutivo', 'tipo', 'categoria', 'tercero_id', 'frentes_ids', 'descripcion_actividad'],
      order: [['consecutivo', 'ASC']],
    }),
    Frente.findAll({ include: [{ model: Proyecto, as: 'proyecto', attributes: ['id', 'nombre'] }], order: [['nombre', 'ASC']] }),
    Especialidad.findAll({ attributes: ['id', 'nombre'], order: [['nombre', 'ASC']] }),
    EvaluacionArea.findAll({ where: { activa: true }, order: [['nombre', 'ASC']] }),
  ]);
  return {
    terceros: terceros.map((t) => ({ id: t.id, razonSocial: t.razon_social, nit: t.nit, especialidadIds: (t.especialidades ?? []).map((e) => e.id) })),
    solicitudes: solicitudes.map((s) => ({
      id: s.id,
      consecutivo: s.consecutivo,
      tipo: s.tipo,
      categoria: s.categoria,
      terceroId: s.tercero_id,
      frentesIds: Array.isArray(s.frentes_ids) ? s.frentes_ids : [],
      objeto: s.descripcion_actividad ? String(s.descripcion_actividad).slice(0, 160) : null,
    })),
    frentes: frentes.map((f) => ({ id: f.id, nombre: f.nombre, codigo: f.codigo, etapa: f.etapa, proyecto: f.proyecto?.nombre ?? null, proyectoId: f.proyecto?.id ?? null })),
    proyectos: [...new Map(frentes.filter((f) => f.proyecto).map((f) => [f.proyecto.id, { id: f.proyecto.id, nombre: f.proyecto.nombre }])).values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    especialidades: especialidades.map((e) => ({ id: e.id, nombre: e.nombre })),
    areas: areas.map((a) => ({ id: a.id, nombre: a.nombre })),
  };
}

// ── Desempeño (unificación, fase 4): resumen de un tercero o de una solicitud para su ficha / detalle ──
// Promedio de las finalizadas, su banda, el estado de la EI del tercero (la EI califica a la compañía), la alerta crítica y las
// evaluaciones (incluye borradores visibles; las anuladas no).
async function desempeno({ terceroId, solicitudId }, usuario) {
  let tercero = terceroId ? Number(terceroId) : null;
  if (solicitudId) {
    const s = await Solicitud.findByPk(solicitudId, { attributes: ['id', 'tercero_id'] });
    if (!s) throw new ApiError(404, 'Solicitud no encontrada');
    tercero = s.tercero_id;
  }
  const params = await parametros();
  const hoy = hoyISO();
  const delTercero = tercero ? await finalizadasResumidas({ tercero_id: tercero }) : [];
  const propias = solicitudId ? delTercero.filter((e) => e.solicitudId === Number(solicitudId)) : delTercero;
  const ei = vencimientosEi(delTercero, params, hoy)[0] ?? null;
  const alerta = alertasCriticas(delTercero, params)[0] ?? null;
  const prom = promedio(propias.map((e) => e.puntaje));
  const lista = await listar({ ...(solicitudId ? { solicitudId: Number(solicitudId) } : { terceroId: tercero }), page: 1, pageSize: 50, orden: 'fecha', dir: 'desc' }, usuario);
  return {
    terceroId: tercero,
    promedio: prom,
    banda: bandaDe(prom, params.bandas),
    totalFinalizadas: propias.length,
    evaluacionInicial: ei ? { evaluacionId: ei.evaluacionId, fecha: ei.fechaEi, puntaje: ei.puntajeEi, estado: ei.estado, vence: ei.vence, dias: ei.dias } : { ...estadoVencimiento(null, params, hoy) },
    alertaCritica: alerta ? { racha: alerta.racha, promedioRacha: alerta.promedioRacha, umbral: params.alertaCritica.umbral } : null,
    evaluaciones: lista.items,
  };
}

// Aviso al elegir contratista en una solicitud (lo ve cualquier usuario autenticado, sin permisos de evaluaciones): solo dice si la
// EI está vencida (o no hay) y si tiene alerta crítica. No bloquea nada (decisión del usuario).
async function aviso(terceroId) {
  const params = await parametros();
  const evs = await finalizadasResumidas({ tercero_id: terceroId });
  const ei = vencimientosEi(evs, params, hoyISO())[0] ?? null;
  const alerta = alertasCriticas(evs, params)[0] ?? null;
  return {
    evaluado: evs.length > 0,
    evaluacionInicial: ei ? { estado: ei.estado, vence: ei.vence, dias: ei.dias } : { estado: 'SIN_EI', vence: null, dias: null },
    alertaCritica: alerta ? { racha: alerta.racha, promedioRacha: alerta.promedioRacha, umbral: params.alertaCritica.umbral } : null,
  };
}

// Listado de evaluaciones con filtros y paginación.
async function listar(f, usuario) {
  const where = {};
  if (f.tipo) where.tipo = f.tipo;
  if (f.estado) where.estado = f.estado;
  else where.estado = { [Op.ne]: 'ANULADA' };
  // Los borradores ajenos no se listan (salvo a quien puede editarlos o anularlos).
  if (!(await puede(usuario, 'editar_evaluaciones')) && !(await puede(usuario, 'anular_evaluaciones'))) {
    where[Op.or] = [{ estado: { [Op.ne]: 'BORRADOR' } }, { creado_por: usuario.id }];
  }
  if (f.terceroId) where.tercero_id = f.terceroId;
  if (f.solicitudId) where.solicitud_id = f.solicitudId;
  if (f.frenteId) where.frente_id = f.frenteId;
  // Por proyecto (revisión de OpenProject, HU-21): el del frente de la evaluación.
  if (f.proyectoId) where['$frente.proyecto_id$'] = f.proyectoId;
  if (f.especialidadId) where.especialidad_id = f.especialidadId;
  if (f.desde || f.hasta) where.fecha = { ...(f.desde ? { [Op.gte]: f.desde } : {}), ...(f.hasta ? { [Op.lte]: f.hasta } : {}) };
  if (f.origen) where.origen = f.origen;
  if (f.q) {
    const like = `%${f.q.trim()}%`;
    // El NIT solo entra si el texto trae dígitos: '%' solo casaría con cualquier NIT y la búsqueda devolvería todo.
    const porNit = normalizarNit(f.q) ? [{ nit: { [Op.like]: `${normalizarNit(f.q)}%` } }] : [];
    where[Op.and] = [{ [Op.or]: [{ contratista: { [Op.iLike]: like } }, { consecutivo: { [Op.iLike]: like } }, ...porNit, { '$solicitud.consecutivo$': { [Op.iLike]: like } }] }];
  }
  const params = await parametros();
  if (f.banda) {
    const { muyConfiable, confiable, aceptable } = params.bandas;
    const rangos = { MUY_CONFIABLE: [muyConfiable, 10000], CONFIABLE: [confiable, muyConfiable], ACEPTABLE: [aceptable, confiable], CRITICO: [-1, aceptable] };
    const [min, max] = rangos[f.banda];
    where.puntaje = { [Op.gte]: min, [Op.lt]: max };
  }
  const columnas = { fecha: 'fecha', puntaje: 'puntaje', contratista: 'contratista', consecutivo: 'consecutivo', tipo: 'tipo', estado: 'estado', solicitud: sequelize.literal('"solicitud"."consecutivo"') };
  const sentido = (f.dir ?? (f.orden === 'contratista' || f.orden === 'consecutivo' ? 'asc' : 'desc')) === 'asc' ? 'ASC NULLS LAST' : 'DESC NULLS LAST';
  const { rows, count } = await Evaluacion.findAndCountAll({
    where,
    include: INCLUDE,
    order: [[columnas[f.orden] ?? 'fecha', sentido], ['id', 'DESC']],
    limit: f.pageSize,
    offset: (f.page - 1) * f.pageSize,
    distinct: true,
    subQuery: false,
  });
  return { items: rows.map((e) => serializar(e, { banda: bandaDe(e.puntaje, params.bandas), respuestas: undefined })), total: count, page: f.page, pageSize: f.pageSize };
}

module.exports = {
  crear,
  actualizar,
  reabrir,
  corregirImportada,
  anular,
  eliminar,
  detalle,
  listar,
  opciones,
  desempeno,
  aviso,
  previa,
  finalizadasResumidas,
  resumir,
  siguienteConsecutivo,
  faltantesParaFinalizar,
  limpiarRespuestas,
  valoresDe,
  registrar,
  hoyISO,
  normalizarNit,
  normalizarEtapa,
  EDITABLES_FINALIZADA,
  REGEX_CODIGO_OBRA,
};
