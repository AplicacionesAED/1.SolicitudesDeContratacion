// Cuadro maestro, exportación a Excel y tablero de las evaluaciones (de la app Evaluaciones; unificación con Contratación, fase 5,
// 2026-12-02). Se calculan sobre las evaluaciones FINALIZADAS (utils/evaluacionConsolidado.js). El "contrato" es la solicitud
// completada y la compañía, el tercero. La portada propia de Evaluaciones no se trajo: Contratación tiene su Inicio.
const ExcelJS = require('exceljs');
const { Op } = require('sequelize');
const { Evaluacion, EvaluacionFormatoVersion, EvaluacionAlertaAtendida } = require('./evaluacion.model');
const Solicitud = require('../solicitud/solicitud.model');
const Tercero = require('../tercero/tercero.model');
const CronogramaContrato = require('../solicitud/cronogramaContrato.model');
const c = require('../../utils/evaluacionConsolidado');
const { bandaDe, calcularPuntaje } = require('../../utils/evaluacionPuntaje');
const { clave } = require('../../utils/evaluacionTexto');
const { parametros } = require('./evaluacionCatalogo.service');
const evaluaciones = require('./evaluacion.service');

const hoy = () => evaluaciones.hoyISO();

// Filtros comunes sobre las evaluaciones (antes de agrupar).
function filtrarEvaluaciones(evs, f) {
  return evs.filter((e) => {
    if (f.especialidadId && e.especialidadId !== f.especialidadId) return false;
    if (f.frenteId && e.frenteId !== f.frenteId) return false;
    if (f.proyectoId && e.proyectoId !== f.proyectoId) return false;
    if (f.etapa && e.etapa !== f.etapa) return false;
    if (f.terceroId && e.terceroId !== f.terceroId) return false;
    if (f.tipo && e.tipo !== f.tipo) return false;
    if (f.desde && e.fecha < f.desde) return false;
    if (f.hasta && e.fecha > f.hasta) return false;
    if (f.mes && e.fecha.slice(0, 7) !== f.mes) return false;
    if (f.q) {
      const q = clave(f.q);
      const digitos = f.q.replace(/\D/g, '');
      if (!clave(e.contratista).includes(q) && !(digitos && String(e.nit ?? '').includes(digitos)) && !clave(e.solicitudConsecutivo ?? '').includes(q)) return false;
    }
    return true;
  });
}

function filtrarFilas(filas, f) {
  return filas.filter((r) => {
    if (f.estadoEi && r.vencimientoEi.estado !== f.estadoEi) return false;
    if (f.banda && r.banda?.clave !== f.banda) return false;
    return true;
  });
}

// Orden por columna: valor de la fila; los vacíos siempre al final.
const VALOR_ORDEN = {
  reciente: (r) => r.ultimaFecha,
  contratista: (r) => r.contratista,
  solicitud: (r) => r.solicitud,
  frente: (r) => r.frenteCodigo ?? r.frente,
  ei: (r) => r.eiEmpresa?.puntaje,
  vence: (r) => r.vencimientoEi.dias,
  es: (r) => r.es?.puntaje,
  ef: (r) => r.ef?.puntaje,
  promedio: (r) => r.promedioFila,
  empresa: (r) => r.promedioEmpresa,
};
const DIR_DEFECTO = { reciente: 'desc', promedio: 'desc', empresa: 'desc', ei: 'desc', es: 'desc', ef: 'desc' };
function ordenarFilas(filas, orden = 'reciente', dir) {
  const valor = VALOR_ORDEN[orden] ?? VALOR_ORDEN.reciente;
  const signo = (dir ?? DIR_DEFECTO[orden] ?? 'asc') === 'desc' ? -1 : 1;
  return filas.sort((a, b) => {
    const x = valor(a);
    const y = valor(b);
    if (x === null || x === undefined) return y === null || y === undefined ? 0 : 1;
    if (y === null || y === undefined) return -1;
    return signo * (typeof x === 'string' ? x.localeCompare(y, 'es') : x - y);
  });
}

async function filasCuadro(f) {
  const params = await parametros();
  const evs = filtrarEvaluaciones(await evaluaciones.finalizadasResumidas(), f);
  return ordenarFilas(filtrarFilas(c.construirCuadro(evs, params, hoy()), f), f.orden, f.dir);
}

async function cuadro(f) {
  const filas = await filasCuadro(f);
  const page = f.page ?? 1;
  const pageSize = f.pageSize ?? 25;
  return { items: filas.slice((page - 1) * pageSize, page * pageSize), total: filas.length, page, pageSize };
}

// ── Excel de la base maestra: las columnas de la base de SharePoint (y en su orden), con la solicitud y los consecutivos al final. ──
const COLUMNAS_BASE = [
  ['ESPECIALIDADES', (r) => r.especialidad],
  ['CONTRATISTA', (r) => r.contratista],
  ['NIT', (r) => r.nit],
  ['ETAPA', (r) => r.etapa],
  ['FRENTE ', (r) => r.frente],
  ['CODIGO DE OBRA', (r) => r.codigoObra],
  ['PUNTAJE E.I', (r) => r.eiEmpresa?.puntaje ?? null],
  ['FECHA  E.I', (r) => r.eiEmpresa?.fecha ?? null],
  ['VENCIMIENTO E.I', (r) => r.vencimientoEi.vence],
  ['PUNTAJE E.S', (r) => r.es?.puntaje ?? null],
  ['ESTADO CONTRATISTA', (r) => r.estadoObra],
  ['PUNTAJE E.F', (r) => r.ef?.puntaje ?? null],
  ['PROMEDIO DE EVALUACIONES POR FRENTE', (r) => r.promedioFila],
  ['PROMEDIO DE EVALUACIONES POR COMPAÑÍA', (r) => r.promedioEmpresa],
  ['EVALUADOR', (r) => r.evaluador],
  ['CEDULA EVALUADOR', (r) => r.cedulaEvaluador],
  ['JUSTIFICACION E.I', (r) => r.justificacion.EI],
  ['JUSTIFICACION E.S', (r) => r.justificacion.ES],
  ['JUSTIFICACION E.F', (r) => r.justificacion.EF],
  ['OBSERVACIONES', (r) => r.observaciones],
  ['SOLICITUD', (r) => r.solicitud],
  ['CONSECUTIVO E.S', (r) => r.es?.consecutivo ?? null],
  ['CONSECUTIVO E.F', (r) => r.ef?.consecutivo ?? null],
  ['ESTADO VIGENCIA E.I', (r) => ({ VIGENTE: 'Vigente', POR_VENCER: 'Por vencer', VENCIDA: 'Vencida', SIN_EI: 'Sin E.I' })[r.vencimientoEi.estado]],
];

const aFechaExcel = (iso) => {
  if (!iso) return null;
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d));
};

async function exportarCuadro(f) {
  const filas = await filasCuadro(f);
  const libro = new ExcelJS.Workbook();
  libro.creator = 'Contrataciones AED · Evaluaciones de contratistas';
  const hoja = libro.addWorksheet('BASE DATOS EVALUACIONES', { views: [{ state: 'frozen', ySplit: 1 }] });
  hoja.columns = COLUMNAS_BASE.map(([titulo]) => ({ header: titulo, key: titulo, width: Math.max(12, Math.min(40, titulo.length + 4)) }));
  for (const r of filas) {
    const fila = {};
    for (const [titulo, valor] of COLUMNAS_BASE) {
      let v = valor(r);
      if (/FECHA|VENCIMIENTO E\.I$/.test(titulo)) v = aFechaExcel(v);
      fila[titulo] = v ?? null;
    }
    hoja.addRow(fila);
  }
  hoja.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  hoja.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2F4C' } };
  for (const t of ['FECHA  E.I', 'VENCIMIENTO E.I']) hoja.getColumn(t).numFmt = 'dd/mm/yyyy';
  for (const t of ['PUNTAJE E.I', 'PUNTAJE E.S', 'PUNTAJE E.F', 'PROMEDIO DE EVALUACIONES POR FRENTE', 'PROMEDIO DE EVALUACIONES POR COMPAÑÍA']) hoja.getColumn(t).numFmt = '0.0';
  hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUMNAS_BASE.length } };
  return { buffer: await libro.xlsx.writeBuffer(), nombre: `evaluaciones_contratistas_${hoy()}.xlsx` };
}

// Puntaje por norma ISO con las respuestas reales: los criterios de cada evaluación se agrupan por su norma y se califican aparte.
async function porNorma(ids) {
  if (!ids.length) return [];
  const filas = await Evaluacion.findAll({ where: { id: { [Op.in]: ids } }, attributes: ['id', 'formato_version_id', 'respuestas'] });
  const formatos = new Map((await EvaluacionFormatoVersion.findAll()).map((fv) => [fv.id, fv.criterios]));
  const normas = new Map();
  for (const e of filas) {
    const criterios = formatos.get(e.formato_version_id) ?? [];
    const grupos = new Map();
    for (const cr of criterios) if (cr.norma) grupos.set(cr.norma, [...(grupos.get(cr.norma) ?? []), cr]);
    const valores = Object.fromEntries(Object.entries(e.respuestas ?? {}).map(([k, v]) => [k, v?.valor ?? null]));
    for (const [norma, crs] of grupos) {
      const r = calcularPuntaje(crs, valores);
      if (r.faltantes.length === crs.length || r.sinCriteriosAplicables) continue;
      if (!normas.has(norma)) normas.set(norma, []);
      normas.get(norma).push(r.total);
    }
  }
  return [...normas.entries()].map(([norma, puntajes]) => ({ norma, promedio: c.promedio(puntajes), evaluaciones: puntajes.length })).sort((a, b) => a.norma.localeCompare(b.norma));
}

function agrupar(filas, claveDe, nombreDe) {
  const grupos = new Map();
  for (const r of filas) {
    const k = claveDe(r);
    if (k === null || k === undefined || k === '') continue;
    if (!grupos.has(k)) grupos.set(k, { clave: k, nombre: nombreDe(r), filas: 0, evaluaciones: 0, promedios: [] });
    const g = grupos.get(k);
    g.filas += 1;
    g.evaluaciones += r.totalEvaluaciones;
    g.promedios.push(r.promedioFila);
  }
  return [...grupos.values()].map(({ promedios, ...g }) => ({ ...g, promedio: c.promedio(promedios) })).sort((a, b) => (b.promedio ?? -1) - (a.promedio ?? -1));
}

// Contratos evaluables (solicitudes completadas) con su vigencia: VIGENTE mientras el cronograma no haya terminado (sin cronograma
// también se toma vigente); TERMINADO si su fecha de fin ya pasó.
async function contratosVigencia() {
  const filas = await Solicitud.findAll({
    where: { estado: 'COMPLETADA', tipo: ['CONTRATO', 'ORDEN_SERVICIO'] },
    attributes: ['id', 'consecutivo', 'tercero_id', 'descripcion_actividad'],
    include: [
      { model: Tercero, as: 'tercero', attributes: ['id', 'razon_social', 'nit'] },
      { model: CronogramaContrato, as: 'cronograma', attributes: ['fecha_fin'] },
    ],
  });
  const hoyIso = hoy();
  return filas.map((s) => ({
    id: s.id,
    numero: s.consecutivo,
    estado: s.cronograma?.fecha_fin && String(s.cronograma.fecha_fin).slice(0, 10) < hoyIso ? 'TERMINADO' : 'VIGENTE',
    terceroId: s.tercero_id,
    nit: s.tercero ? evaluaciones.normalizarNit(s.tercero.nit) || null : null,
    contratista: s.tercero?.razon_social ?? null,
    objeto: s.descripcion_actividad,
  }));
}

// Clave de una alerta para su estado de atención: incluye la fecha que la originó (si cambia, vuelve a estar pendiente).
const claveCritica = (a) => `CRITICA|${a.empresa}|${a.ultimaFecha}`;
const claveEi = (v) => `EI_${v.estado}|${v.empresa}|${v.vence}`;
async function clavesAtendidas(claves) {
  if (!claves.length) return new Set();
  return new Set((await EvaluacionAlertaAtendida.findAll({ where: { clave: claves }, attributes: ['clave'] })).map((x) => x.clave));
}

// Contratos vigentes que todavía no tienen una ES ni una EF finalizada (revisión de OpenProject, HU-05: ver los contratos
// pendientes de evaluar).
function contratosSinSeguimiento(contratos, evaluacionesFinalizadas) {
  const conSeguimiento = new Set(evaluacionesFinalizadas.filter((e) => e.solicitudId && e.tipo !== 'EI').map((e) => e.solicitudId));
  return contratos.filter((x) => x.estado === 'VIGENTE' && !conSeguimiento.has(x.id));
}

// Resumen para el Inicio de Contratación (HU-02): cifras de evaluaciones y lo que hay que atender.
async function resumenInicio(usuario) {
  const params = await parametros();
  const todas = await evaluaciones.finalizadasResumidas();
  const contratos = await contratosVigencia();
  const prom = c.promedio(todas.map((e) => e.puntaje));
  const borradores = await Evaluacion.count({ where: { estado: 'BORRADOR', creado_por: usuario.id } });
  return {
    finalizadas: todas.length,
    porTipo: Object.fromEntries(['EI', 'ES', 'EF'].map((t) => [t, todas.filter((e) => e.tipo === t).length])),
    promedio: prom,
    banda: bandaDe(prom, params.bandas),
    // Solo las pendientes: una alerta marcada como atendida ya no cuenta.
    ...(await (async () => {
      const criticas = c.alertasCriticas(todas, params);
      const vencidas = c.vencimientosEi(todas, params, hoy()).filter((v) => v.estado === 'VENCIDA');
      const atendidas = await clavesAtendidas([...criticas.map(claveCritica), ...vencidas.map(claveEi)]);
      return { criticas: criticas.filter((a) => !atendidas.has(claveCritica(a))).length, eiVencidas: vencidas.filter((v) => !atendidas.has(claveEi(v))).length };
    })()),
    sinSeguimiento: contratosSinSeguimiento(contratos, todas).length,
    misBorradores: borradores,
  };
}

async function marcarAlerta(clave, atendida, usuario) {
  if (atendida) await EvaluacionAlertaAtendida.findOrCreate({ where: { clave }, defaults: { clave, usuario_id: usuario.id, usuario_nombre: usuario.nombre } });
  else await EvaluacionAlertaAtendida.destroy({ where: { clave } });
  return { clave, atendida };
}

async function tablero(f) {
  const params = await parametros();
  const todas = await evaluaciones.finalizadasResumidas();
  const evs = filtrarEvaluaciones(todas, f);
  const filas = filtrarFilas(c.construirCuadro(evs, params, hoy()), f);

  // Compañías: promedio de sus filas; semáforo por compañía.
  const empresas = new Map();
  for (const r of filas) if (!empresas.has(r.empresa)) empresas.set(r.empresa, r.promedioEmpresa);
  const promediosEmpresa = [...empresas.values()].filter((v) => v !== null);
  const semaforo = { MUY_CONFIABLE: 0, CONFIABLE: 0, ACEPTABLE: 0, CRITICO: 0 };
  for (const p of promediosEmpresa) semaforo[bandaDe(p, params.bandas).clave] += 1;

  const tipos = ['EI', 'ES', 'EF'];
  const porTipo = Object.fromEntries(tipos.map((t) => [t, { promedio: c.promedio(evs.filter((e) => e.tipo === t).map((e) => e.puntaje)), total: evs.filter((e) => e.tipo === t).length }]));

  const meses = new Map();
  for (const e of evs) {
    const m = e.fecha.slice(0, 7);
    if (!meses.has(m)) meses.set(m, { mes: m, EI: 0, ES: 0, EF: 0, promedios: [] });
    meses.get(m)[e.tipo] += 1;
    meses.get(m).promedios.push(e.puntaje);
  }
  const porMes = [...meses.values()].sort((a, b) => (a.mes < b.mes ? -1 : 1)).map(({ promedios, ...m }) => ({ ...m, promedio: c.promedio(promedios) }));

  const tendencias = c.tendencias(evs, params);
  const porContratista = agrupar(filas, (r) => r.empresa, (r) => r.contratista).map((g) => ({ ...g, terceroId: filas.find((r) => r.empresa === g.clave)?.terceroId ?? null, tendencia: tendencias.get(g.clave) ?? null }));

  // Alertas: siempre sobre todas las evaluaciones (no dependen de los filtros de fecha).
  const contratos = await contratosVigencia();
  const pendientes = c.pendientesEi(contratos, todas, params, hoy());
  const sinSeguimiento = contratosSinSeguimiento(contratos, todas);
  const vencimientos = c.vencimientosEi(todas, params, hoy()).filter((v) => v.estado !== 'VIGENTE');

  // Estado de atención (HU-31): cada alerta lleva su clave y, si alguien la marcó, quién y cuándo.
  const criticas = c.alertasCriticas(todas, params);
  const atendidas = new Map((await EvaluacionAlertaAtendida.findAll({ where: { clave: [...criticas.map(claveCritica), ...vencimientos.map(claveEi)] } })).map((x) => [x.clave, { por: x.usuario_nombre, fecha: x.creado_en }]));
  const conAtencion = (clave) => ({ clave, atendida: atendidas.get(clave) ?? null });

  return {
    kpis: {
      contratistas: empresas.size,
      filas: filas.length,
      evaluaciones: evs.length,
      promedioGeneral: c.promedio(promediosEmpresa),
      bandaGeneral: bandaDe(c.promedio(promediosEmpresa), params.bandas),
    },
    semaforo,
    porTipo,
    porMes,
    porContratista,
    porEspecialidad: agrupar(filas, (r) => r.especialidadId ?? r.especialidad, (r) => r.especialidad ?? 'Sin especialidad'),
    porFrente: agrupar(filas, (r) => r.frenteId ?? r.frente, (r) => r.frente ?? 'Sin frente'),
    porEtapa: agrupar(filas, (r) => r.etapa, (r) => `Etapa ${String(r.etapa).replace(/^E/, '')}`),
    porNorma: (await porNorma(evs.map((e) => e.id))).map((n) => ({ ...n, banda: bandaDe(n.promedio, params.bandas) })),
    alertas: {
      criticas: criticas.map((a) => ({ ...a, ...conAtencion(claveCritica(a)) })),
      vencimientos: vencimientos.map((v) => ({ ...v, ...conAtencion(claveEi(v)) })),
      pendientesEi: pendientes.slice(0, 200),
      totalPendientesEi: pendientes.length,
      sinSeguimiento: sinSeguimiento.slice(0, 200),
      totalSinSeguimiento: sinSeguimiento.length,
    },
    parametros: { bandas: params.bandas, alertaCritica: params.alertaCritica, vigenciaEi: params.vigenciaEi },
  };
}

module.exports = { cuadro, exportarCuadro, tablero, resumenInicio, marcarAlerta, COLUMNAS_BASE };
