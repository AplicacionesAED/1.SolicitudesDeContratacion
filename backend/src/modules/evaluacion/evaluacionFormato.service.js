// Formatos de evaluación versionados (de la app Evaluaciones, unificación 2026-12-02). Guardar cambios crea SIEMPRE una versión
// nueva y vigente; las evaluaciones ya hechas siguen ligadas a la suya. Nunca se editan los criterios de una versión existente.
const ApiError = require('../../utils/ApiError');
const sequelize = require('../../config/db');
const { Evaluacion, EvaluacionFormatoVersion } = require('./evaluacion.model');
const { ESCALAS } = require('../../utils/evaluacionPuntaje');

const serializar = (f, enUso = undefined) => ({
  id: f.id,
  tipo: f.tipo,
  version: f.version,
  nombre: f.nombre,
  codigo: f.codigo,
  puntajeMinimo: f.puntaje_minimo,
  criterios: f.criterios,
  vigente: f.vigente,
  notas: f.notas,
  creadoEn: f.creado_en,
  ...(enUso !== undefined ? { evaluaciones: enUso } : {}),
});

async function vigente(tipo) {
  const f = await EvaluacionFormatoVersion.findOne({ where: { tipo, vigente: true } });
  if (!f) throw new ApiError(409, `No hay una versión vigente del formato ${tipo}`);
  return f;
}

async function vigentes() {
  const filas = await EvaluacionFormatoVersion.findAll({ where: { vigente: true }, order: [['tipo', 'ASC']] });
  return filas.map((f) => serializar(f));
}

async function versiones(tipo) {
  const filas = await EvaluacionFormatoVersion.findAll({ where: { tipo }, order: [['version', 'DESC']] });
  const conteos = await Evaluacion.count({ where: { tipo }, group: ['formato_version_id'] });
  const uso = new Map(conteos.map((c) => [c.formato_version_id, Number(c.count)]));
  return filas.map((f) => serializar(f, uso.get(f.id) ?? 0));
}

async function obtener(id) {
  const f = await EvaluacionFormatoVersion.findByPk(id);
  if (!f) throw new ApiError(404, 'Versión de formato no encontrada');
  return f;
}

// Reglas de un formato: al menos un criterio, pesos positivos que sumen 100 %, escala conocida y, si trae niveles propios (rúbrica),
// exactamente los valores de su escala.
function validarCriterios(criterios) {
  if (!criterios.length) throw new ApiError(422, 'El formato necesita al menos un criterio');
  const suma = criterios.reduce((s, c) => s + Number(c.peso), 0);
  if (Math.abs(suma - 1) > 0.0005) throw new ApiError(422, `Los pesos deben sumar 100 % (hoy suman ${Math.round(suma * 1000) / 10} %)`);
  const ids = new Set();
  return criterios.map((c, i) => {
    if (!ESCALAS[c.escala]) throw new ApiError(422, `Criterio ${i + 1}: escala desconocida`);
    if (!(Number(c.peso) > 0)) throw new ApiError(422, `Criterio ${i + 1}: el peso debe ser mayor que 0`);
    const id = c.id && !ids.has(c.id) ? c.id : `c${i + 1}-${Date.now().toString(36)}`;
    ids.add(id);
    const limpio = { id, nombre: c.nombre.trim(), norma: c.norma?.trim() || null, descripcion: c.descripcion?.trim() || null, peso: Number(c.peso), escala: c.escala };
    if (c.niveles?.length) {
      const esperados = ESCALAS[c.escala].niveles.map((n) => n.valor).sort();
      const valores = c.niveles.map((n) => Number(n.valor)).sort();
      if (JSON.stringify(esperados) !== JSON.stringify(valores)) throw new ApiError(422, `Criterio ${i + 1}: la rúbrica debe describir los niveles ${esperados.join(', ')}`);
      limpio.niveles = c.niveles.map((n) => ({ valor: Number(n.valor), texto: n.texto.trim() })).sort((a, b) => a.valor - b.valor);
    }
    return limpio;
  });
}

async function nuevaVersion(tipo, datos, usuario) {
  const criterios = validarCriterios(datos.criterios);
  return sequelize.transaction(async (transaction) => {
    const ultima = await EvaluacionFormatoVersion.max('version', { where: { tipo }, transaction });
    await EvaluacionFormatoVersion.update({ vigente: false }, { where: { tipo }, transaction });
    const f = await EvaluacionFormatoVersion.create(
      { tipo, version: (ultima ?? 0) + 1, nombre: datos.nombre, codigo: datos.codigo || null, puntaje_minimo: datos.puntajeMinimo, criterios, vigente: true, notas: datos.notas || null, creado_por: usuario.id },
      { transaction }
    );
    return serializar(f, 0);
  });
}

// Volver a una versión anterior (la deja vigente).
async function activar(id) {
  const f = await obtener(id);
  await sequelize.transaction(async (transaction) => {
    await EvaluacionFormatoVersion.update({ vigente: false }, { where: { tipo: f.tipo }, transaction });
    await f.update({ vigente: true }, { transaction });
  });
  return serializar(f);
}

module.exports = { vigente, vigentes, versiones, obtener, nuevaVersion, activar, serializar, validarCriterios };
