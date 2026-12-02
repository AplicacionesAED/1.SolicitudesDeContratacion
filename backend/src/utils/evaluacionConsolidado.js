// Calculos sobre la lista de evaluaciones FINALIZADAS (funciones puras, sin base de datos): cuadro maestro, promedios por compania,
// vencimiento de la evaluacion inicial, alertas criticas, pendientes de EI y tendencias. Las fechas son strings 'YYYY-MM-DD'.
//
// Traido de la app Evaluaciones (unificacion 2026-12-02): el proveedor es el TERCERO y el contrato, la SOLICITUD completada.
// Una evaluacion "resumida" (ver evaluacion.service#resumir) trae: id, consecutivo, tipo, fecha, puntaje, solicitudId, solicitudConsecutivo,
// terceroId, nit, contratista, especialidadId, especialidad, frenteId, frenteCodigo, frenteNombre, etapa, codigoObra, estadoObra,
// evaluadorNombre, evaluadorCedula, justificacion, observaciones.
const { bandaDe } = require('./evaluacionPuntaje');

// Solo letras y numeros, sin tildes: para comparar nombres con distinta puntuacion.
const clave = (valor) =>
  String(valor ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

const DIA_MS = 86400000;
const aUTC = (fecha) => {
  const [a, m, d] = String(fecha).slice(0, 10).split('-').map(Number);
  return Date.UTC(a, m - 1, d);
};
const sumarDias = (fecha, dias) => new Date(aUTC(fecha) + dias * DIA_MS).toISOString().slice(0, 10);
const diasEntre = (desde, hasta) => Math.round((aUTC(hasta) - aUTC(desde)) / DIA_MS);
const promedio = (nums) => {
  const v = nums.filter((n) => n !== null && n !== undefined && !Number.isNaN(Number(n))).map(Number);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
};

// La compania se identifica por el tercero vinculado, si no por NIT normalizado y, sin NIT, por su nombre.
function claveEmpresa(e) {
  if (e.terceroId) return `T:${e.terceroId}`;
  if (e.nit) return `NIT:${e.nit}`;
  return `NOM:${clave(e.contratista)}`;
}

// Una fila del cuadro maestro = un contrato (la solicitud); sin solicitud, la compania en un frente y etapa.
function claveFila(e) {
  if (e.solicitudId) return `S:${e.solicitudId}`;
  return `${claveEmpresa(e)}|F:${e.frenteId ?? clave(e.frenteNombre ?? '')}|${e.etapa ?? ''}`;
}

const masReciente = (a, b) => (!a ? b : a.fecha > b.fecha || (a.fecha === b.fecha && a.id > b.id) ? a : b);
const ordenCronologico = (a, b) => (a.fecha === b.fecha ? a.id - b.id : a.fecha < b.fecha ? -1 : 1);

// Ultima EI de cada compania (la EI califica a la compania, no a un contrato).
function ultimasEi(evaluaciones) {
  const porEmpresa = new Map();
  for (const e of evaluaciones) if (e.tipo === 'EI') porEmpresa.set(claveEmpresa(e), masReciente(porEmpresa.get(claveEmpresa(e)), e));
  return porEmpresa;
}

function estadoVencimiento(fechaEi, params, hoy) {
  if (!fechaEi) return { estado: 'SIN_EI', vence: null, dias: null };
  const vence = sumarDias(fechaEi, params.vigenciaEi.dias);
  const dias = diasEntre(hoy, vence);
  const estado = dias < 0 ? 'VENCIDA' : dias <= params.vigenciaEi.avisoDias ? 'POR_VENCER' : 'VIGENTE';
  return { estado, vence, dias };
}

function construirCuadro(evaluaciones, params, hoy) {
  const filas = new Map();
  for (const e of evaluaciones) {
    const k = claveFila(e);
    if (!filas.has(k)) filas.set(k, { clave: k, evaluaciones: [] });
    filas.get(k).evaluaciones.push(e);
  }
  const eiPorEmpresa = ultimasEi(evaluaciones);
  const resultado = [...filas.values()].map(({ clave: k, evaluaciones: evs }) => {
    const ultima = { EI: null, ES: null, EF: null };
    let reciente = null;
    for (const e of evs) {
      ultima[e.tipo] = masReciente(ultima[e.tipo], e);
      reciente = masReciente(reciente, e);
    }
    const empresa = claveEmpresa(reciente);
    const eiEmpresa = eiPorEmpresa.get(empresa) ?? null;
    const promedioFila = promedio([ultima.EI?.puntaje, ultima.ES?.puntaje, ultima.EF?.puntaje]);
    return {
      clave: k,
      empresa,
      solicitudId: reciente.solicitudId ?? null,
      solicitud: reciente.solicitudConsecutivo ?? null,
      terceroId: reciente.terceroId ?? null,
      contratista: reciente.contratista,
      nit: reciente.nit,
      especialidad: reciente.especialidad ?? null,
      especialidadId: reciente.especialidadId ?? null,
      frenteId: reciente.frenteId ?? null,
      frente: reciente.frenteNombre ?? null,
      frenteCodigo: reciente.frenteCodigo ?? null,
      etapa: reciente.etapa ?? null,
      codigoObra: reciente.codigoObra ?? reciente.frenteCodigo ?? null,
      ei: ultima.EI ? { id: ultima.EI.id, puntaje: ultima.EI.puntaje, fecha: ultima.EI.fecha, consecutivo: ultima.EI.consecutivo } : null,
      es: ultima.ES ? { id: ultima.ES.id, puntaje: ultima.ES.puntaje, fecha: ultima.ES.fecha, consecutivo: ultima.ES.consecutivo } : null,
      ef: ultima.EF ? { id: ultima.EF.id, puntaje: ultima.EF.puntaje, fecha: ultima.EF.fecha, consecutivo: ultima.EF.consecutivo } : null,
      // La EI que vale para la fila es la ultima de la compania (aunque se haya hecho en otro contrato).
      eiEmpresa: eiEmpresa ? { id: eiEmpresa.id, puntaje: eiEmpresa.puntaje, fecha: eiEmpresa.fecha } : null,
      vencimientoEi: estadoVencimiento(eiEmpresa?.fecha ?? null, params, hoy),
      estadoObra: (ultima.EF ?? ultima.ES)?.estadoObra ?? null,
      promedioFila,
      banda: bandaDe(promedioFila, params.bandas),
      evaluador: reciente.evaluadorNombre ?? null,
      cedulaEvaluador: reciente.evaluadorCedula ?? null,
      justificacion: { EI: ultima.EI?.justificacion ?? null, ES: ultima.ES?.justificacion ?? null, EF: ultima.EF?.justificacion ?? null },
      observaciones: reciente.observaciones ?? null,
      totalEvaluaciones: evs.length,
      ultimaFecha: reciente.fecha,
    };
  });
  // Promedio de la compania = promedio de los promedios de sus filas.
  const porEmpresa = new Map();
  for (const f of resultado) {
    if (!porEmpresa.has(f.empresa)) porEmpresa.set(f.empresa, []);
    porEmpresa.get(f.empresa).push(f.promedioFila);
  }
  for (const f of resultado) {
    f.promedioEmpresa = promedio(porEmpresa.get(f.empresa));
    f.bandaEmpresa = bandaDe(f.promedioEmpresa, params.bandas);
  }
  return resultado.sort((a, b) => (a.ultimaFecha < b.ultimaFecha ? 1 : a.ultimaFecha > b.ultimaFecha ? -1 : 0));
}

// Alerta critica: la compania lleva N evaluaciones SEGUIDAS (las mas recientes, de cualquier tipo) por debajo del umbral. Se mira la
// racha actual: si la ultima evaluacion ya supero el umbral, la alerta se apaga.
function alertasCriticas(evaluaciones, params) {
  const porEmpresa = new Map();
  for (const e of evaluaciones) {
    if (e.puntaje === null || e.puntaje === undefined) continue;
    const k = claveEmpresa(e);
    if (!porEmpresa.has(k)) porEmpresa.set(k, []);
    porEmpresa.get(k).push(e);
  }
  const alertas = [];
  for (const [empresa, evs] of porEmpresa) {
    evs.sort(ordenCronologico);
    let racha = 0;
    for (let i = evs.length - 1; i >= 0 && Number(evs[i].puntaje) < params.alertaCritica.umbral; i--) racha++;
    if (racha >= params.alertaCritica.consecutivas) {
      const ultimas = evs.slice(-racha);
      const ultima = ultimas[ultimas.length - 1];
      alertas.push({
        empresa,
        terceroId: ultima.terceroId ?? null,
        contratista: ultima.contratista,
        nit: ultima.nit,
        racha,
        promedioRacha: promedio(ultimas.map((e) => e.puntaje)),
        ultimaFecha: ultima.fecha,
        evaluaciones: ultimas.map((e) => ({ id: e.id, consecutivo: e.consecutivo, tipo: e.tipo, fecha: e.fecha, puntaje: e.puntaje })),
      });
    }
  }
  return alertas.sort((a, b) => b.racha - a.racha || (a.ultimaFecha < b.ultimaFecha ? 1 : -1));
}

// Vencimiento de la EI por compania (la ultima EI + vigencia).
function vencimientosEi(evaluaciones, params, hoy) {
  return [...ultimasEi(evaluaciones).entries()]
    .map(([empresa, e]) => ({ empresa, terceroId: e.terceroId ?? null, contratista: e.contratista, nit: e.nit, fechaEi: e.fecha, puntajeEi: e.puntaje, evaluacionId: e.id, ...estadoVencimiento(e.fecha, params, hoy) }))
    .sort((a, b) => a.dias - b.dias);
}

// Contratos vigentes cuya compania no tiene una EI vigente (nunca evaluada o vencida). `contratos`: { terceroId, nit, contratista, estado, ... }.
function pendientesEi(contratos, evaluaciones, params, hoy) {
  const eiPorEmpresa = ultimasEi(evaluaciones);
  const pendientes = [];
  for (const c of contratos) {
    if (c.estado !== 'VIGENTE') continue;
    const empresa = claveEmpresa({ terceroId: c.terceroId, nit: c.nit, contratista: c.contratista });
    const ei = eiPorEmpresa.get(empresa);
    const venc = estadoVencimiento(ei?.fecha ?? null, params, hoy);
    if (venc.estado === 'SIN_EI' || venc.estado === 'VENCIDA') pendientes.push({ ...c, motivo: venc.estado, fechaEi: ei?.fecha ?? null, vence: venc.vence });
  }
  return pendientes;
}

// Tendencia por compania: promedio del ultimo mes con evaluaciones frente al mes anterior con evaluaciones.
function tendencias(evaluaciones, params) {
  const porEmpresa = new Map();
  for (const e of evaluaciones) {
    if (e.puntaje === null || e.puntaje === undefined) continue;
    const k = claveEmpresa(e);
    if (!porEmpresa.has(k)) porEmpresa.set(k, new Map());
    const mes = e.fecha.slice(0, 7);
    const meses = porEmpresa.get(k);
    if (!meses.has(mes)) meses.set(mes, []);
    meses.get(mes).push(Number(e.puntaje));
  }
  const resultado = new Map();
  for (const [k, meses] of porEmpresa) {
    const orden = [...meses.keys()].sort();
    if (orden.length < 2) continue;
    const actual = promedio(meses.get(orden[orden.length - 1]));
    const anterior = promedio(meses.get(orden[orden.length - 2]));
    const delta = Math.round((actual - anterior) * 10) / 10;
    resultado.set(k, { actual, anterior, delta, direccion: delta > params.tendencia.umbral ? 'SUBE' : delta < -params.tendencia.umbral ? 'BAJA' : 'ESTABLE' });
  }
  return resultado;
}

module.exports = { claveEmpresa, claveFila, construirCuadro, alertasCriticas, vencimientosEi, pendientesEi, tendencias, estadoVencimiento, promedio, sumarDias, diasEntre };
