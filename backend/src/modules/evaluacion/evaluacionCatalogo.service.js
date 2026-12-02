// Parámetros y áreas solicitantes de las evaluaciones (de la app Evaluaciones, unificación 2026-12-02). Las especialidades y los
// frentes son los de Contratación; ya no hay catálogos propios para ellos.
const ApiError = require('../../utils/ApiError');
const { Evaluacion, EvaluacionArea, EvaluacionParametro } = require('./evaluacion.model');
const { BANDAS_DEFECTO } = require('../../utils/evaluacionPuntaje');

const PARAMETROS_DEFECTO = {
  bandas: BANDAS_DEFECTO,
  alertaCritica: { umbral: 300, consecutivas: 2 },
  vigenciaEi: { dias: 365, avisoDias: 60 },
  tendencia: { umbral: 2 },
  empresa: { nombre: 'AED CONSTRUCTORES S.A.S.', vistoBueno: 'Visto Bueno / Gerencia de Compras' },
};

async function parametros() {
  const filas = await EvaluacionParametro.findAll();
  const valores = Object.fromEntries(filas.map((p) => [p.clave, p.valor]));
  return Object.fromEntries(Object.entries(PARAMETROS_DEFECTO).map(([k, v]) => [k, { ...v, ...(valores[k] ?? {}) }]));
}

// Reglas: las bandas van de mayor a menor dentro de 0-500; los días y conteos, positivos.
function validarParametros(p) {
  const { muyConfiable, confiable, aceptable } = p.bandas;
  if (!(muyConfiable > confiable && confiable > aceptable && aceptable > 0 && muyConfiable <= 500)) {
    throw new ApiError(422, 'Las bandas deben cumplir 500 ≥ Muy confiable > Confiable > Aceptable > 0');
  }
  if (p.alertaCritica.umbral <= 0 || p.alertaCritica.umbral > 500 || p.alertaCritica.consecutivas < 1) throw new ApiError(422, 'La alerta crítica necesita un umbral entre 1 y 500 y al menos 1 evaluación');
  if (p.vigenciaEi.dias < 1 || p.vigenciaEi.avisoDias < 0 || p.vigenciaEi.avisoDias >= p.vigenciaEi.dias) throw new ApiError(422, 'El aviso de vencimiento debe ser menor que la vigencia de la evaluación inicial');
}

async function actualizarParametros(cambios) {
  const actuales = await parametros();
  const nuevos = { ...actuales };
  for (const [k, v] of Object.entries(cambios)) if (k in PARAMETROS_DEFECTO) nuevos[k] = { ...actuales[k], ...v };
  validarParametros(nuevos);
  for (const [clave, valor] of Object.entries(nuevos)) await EvaluacionParametro.upsert({ clave, valor });
  return nuevos;
}

// ── Áreas solicitantes ──
const serializarArea = (a) => ({ id: a.id, nombre: a.nombre, activa: a.activa });

async function listarAreas({ incluirInactivas = false } = {}) {
  const filas = await EvaluacionArea.findAll({ where: incluirInactivas ? {} : { activa: true }, order: [['nombre', 'ASC']] });
  return filas.map(serializarArea);
}

async function crearArea({ nombre }) {
  if (await EvaluacionArea.findOne({ where: { nombre } })) throw new ApiError(409, 'Ya existe un área con ese nombre');
  return serializarArea(await EvaluacionArea.create({ nombre }));
}

async function actualizarArea(id, { nombre, activa }) {
  const area = await EvaluacionArea.findByPk(id);
  if (!area) throw new ApiError(404, 'Área no encontrada');
  if (nombre !== undefined && nombre !== area.nombre && (await EvaluacionArea.findOne({ where: { nombre } }))) throw new ApiError(409, 'Ya existe un área con ese nombre');
  await area.update({ ...(nombre !== undefined ? { nombre } : {}), ...(activa !== undefined ? { activa } : {}) });
  return serializarArea(area);
}

// Un área en uso no se borra (se desactiva); una sin uso, sí.
async function eliminarArea(id) {
  const area = await EvaluacionArea.findByPk(id);
  if (!area) throw new ApiError(404, 'Área no encontrada');
  if (await Evaluacion.count({ where: { area_id: id } })) throw new ApiError(409, 'Está en uso: desactívala en lugar de eliminarla');
  await area.destroy();
}

module.exports = { parametros, actualizarParametros, validarParametros, listarAreas, crearArea, actualizarArea, eliminarArea, PARAMETROS_DEFECTO };
