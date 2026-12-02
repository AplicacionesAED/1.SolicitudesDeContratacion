// Traído de la app Evaluaciones de Contratistas (unificación con Contratación, 2026-12-02).
// Lectura de los archivos que se importan (funciones puras sobre hojas ya leidas como matriz de celdas, o sobre el texto de un PDF).
// Las reglas vienen del prototipo; las diferencias estan comentadas.
const { normalizarNit, normalizarTexto, normalizarEtapa } = require('./evaluacionTexto');

const celda = (v) => (v === null || v === undefined ? '' : v instanceof Date ? v : String(v).trim());
const filaTexto = (fila) => fila.map((v) => normalizarTexto(v instanceof Date ? '' : v)).join(' ');

// Fecha de una celda (Date, ISO o d/m/aaaa) -> 'YYYY-MM-DD' o null.
function aFechaISO(v) {
  if (!v) return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) return new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate())).toISOString().slice(0, 10);
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + v * 86400000).toISOString().slice(0, 10);
  const s = String(v).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s);
  if (m) {
    const anio = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${anio}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return null;
}

const aNumero = (v) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return v;
  const limpio = String(v).replace(/[^0-9,.-]/g, '');
  // "1.234.567,89" (es-CO) o "1,234,567.89"
  const normal = /,\d{1,2}$/.test(limpio) ? limpio.replace(/\./g, '').replace(',', '.') : limpio.replace(/,/g, '');
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
};

// ── Excel mensual de seguimiento (un libro con una hoja por obra/etapa) ──
// Cada hoja: "OBRA/ETAPA", "FECHA" y "MES DEL INFORME" en las primeras filas; fila de encabezado con "CONTRATISTA"; la columna anterior es
// el capitulo (especialidad) y las 6 siguientes, los criterios en este orden. El total del informe va en la columna "TOTAL"/"PUNTAJE"
// despues de los criterios o, si no tiene titulo, en la columna K (la que se valida contra el recalculo).
const CRITERIOS_MENSUAL = [
  { nombre: 'Calidad', peso: 0.25, criterioEs: 'c1' },
  { nombre: 'Cronograma', peso: 0.2, criterioEs: 'c2' },
  { nombre: 'Seguridad y salud en el trabajo', peso: 0.2, criterioEs: 'c4' },
  { nombre: 'Gestión ambiental', peso: 0.15, criterioEs: 'c5' },
  { nombre: 'Capacidad técnica', peso: 0.1, criterioEs: 'c6' },
  { nombre: 'Gestión documental', peso: 0.1, criterioEs: 'c7' },
];
const HOJAS_OMITIDAS = ['CRITERIOS DE CALIFICACION', 'INSTRUCTIVO DE DILIGENCIAMIENTO'];
const COLUMNA_K = 10;

// Puntaje del informe mensual: (calificacion / 5) * peso * 500. Una celda vacia o no numerica es "no aplica" y su peso se reparte (el
// prototipo la contaba como 0 y castigaba el puntaje).
function puntajeMensual(calificaciones) {
  let suma = 0;
  let pesos = 0;
  calificaciones.forEach((v, i) => {
    if (v === null) return;
    suma += (v / 5) * CRITERIOS_MENSUAL[i].peso;
    pesos += CRITERIOS_MENSUAL[i].peso;
  });
  return pesos ? Math.round((suma / pesos) * 500 * 10) / 10 : null;
}

function siguienteNoVacia(fila, desde) {
  for (let i = desde + 1; i < fila.length; i++) if (celda(fila[i]) !== '') return fila[i];
  return null;
}

function analizarHojaMensual(nombreHoja, filas) {
  let obraEtapa = null;
  let fecha = null;
  let mes = null;
  let iEnc = -1;
  let colContratista = -1;
  filas.slice(0, 20).forEach((f, i) => {
    f.forEach((v, j) => {
      const t = normalizarTexto(v);
      if (t === 'OBRA/ETAPA') obraEtapa = String(celda(siguienteNoVacia(f, j)) || '') || null;
      else if (t === 'FECHA') fecha = aFechaISO(siguienteNoVacia(f, j));
      else if (t === 'MES DEL INFORME') mes = String(celda(siguienteNoVacia(f, j)) || '') || null;
      else if (t === 'CONTRATISTA') {
        iEnc = i;
        colContratista = j;
      }
    });
  });
  if (iEnc < 0 || !obraEtapa) return { hoja: nombreHoja, omitida: true, motivo: 'La hoja no tiene OBRA/ETAPA o la fila de encabezado CONTRATISTA' };
  const enc = filas[iEnc].map((v) => normalizarTexto(v));
  const m = /^(.*?)\s*-\s*ETAPA\s*(\d+)\s*$/i.exec(obraEtapa);
  const frenteTexto = m ? m[1].trim() : obraEtapa.trim();
  const etapa = m ? `E${Number(m[2])}` : null;
  const colJust = enc.findIndex((h) => h.startsWith('JUSTIFICACI'));
  const colActivo = enc.findIndex((h) => h === 'ACTIVO');
  const colInactivo = enc.findIndex((h) => h === 'INACTIVO');
  const iniCriterios = colContratista + 1;
  const tituloTotal = enc.findIndex((h, i) => i >= iniCriterios + 6 && /TOTAL|PUNTAJE|CALIFICACION/.test(h));
  const colTotal = tituloTotal >= 0 ? tituloTotal : COLUMNA_K;

  const evaluaciones = [];
  for (const [n, f] of filas.slice(iEnc + 2).entries()) {
    const contratista = String(celda(f[colContratista]) || '').trim();
    if (!contratista) continue;
    const calificaciones = CRITERIOS_MENSUAL.map((_, c) => {
      const v = aNumero(f[iniCriterios + c]);
      return v !== null && v >= 0 && v <= 5 ? v : null;
    });
    const puntaje = puntajeMensual(calificaciones);
    const puntajeArchivo = aNumero(f[colTotal]);
    // La columna del total puede venir en escala de 5 (promedio) o de 500: se lleva a 500 para comparar.
    const archivo500 = puntajeArchivo === null ? null : puntajeArchivo <= 5 ? Math.round(puntajeArchivo * 100 * 10) / 10 : puntajeArchivo;
    const x = (i) => i >= 0 && /X/i.test(String(celda(f[i])));
    const estadoObra = x(colInactivo) ? 'INACTIVO' : x(colActivo) ? 'ACTIVO' : null;
    evaluaciones.push({
      filaArchivo: iEnc + 3 + n,
      especialidadTexto: String(celda(f[colContratista - 1]) || '') || null,
      contratista,
      calificaciones,
      puntaje,
      puntajeArchivo: archivo500,
      diferencia: archivo500 === null || puntaje === null ? null : Math.round((puntaje - archivo500) * 10) / 10,
      justificacion: colJust >= 0 ? String(celda(f[colJust]) || '') || null : null,
      estadoObra,
    });
  }
  return { hoja: nombreHoja, obraEtapa, frenteTexto, etapa, fecha, mes, columnaTotal: colTotal, evaluaciones };
}

function analizarLibroMensual(hojas) {
  return hojas.filter(({ nombre }) => !HOJAS_OMITIDAS.includes(normalizarTexto(nombre))).map(({ nombre, filas }) => analizarHojaMensual(nombre, filas));
}

// ── PDF de una evaluacion (formato del sistema anterior) ──
function analizarTextoPdf(texto, nombreArchivo = '') {
  const t = String(texto).replace(/ /g, ' ');
  const T = `${t} ${nombreArchivo}`.toUpperCase();
  let tipo = 'EI';
  if (/SEGUIMIENTO/.test(T)) tipo = 'ES';
  else if (/EVALUACI[ÓO]N\s+FINAL|DESEMPE[ÑN]O|\bFINAL\b/.test(T) && !/EVALUACI[ÓO]N INICIAL/.test(T)) tipo = 'EF';
  const primero = (...res) => {
    for (const re of res) {
      const m = re.exec(t);
      if (m) return m[1].replace(/\s+/g, ' ').trim();
    }
    return null;
  };
  const puntajes = [...t.matchAll(/100\s*%[^\d]{0,20}?(\d{2,3}(?:[.,]\d+)?)/g)].map((m) => Number(m[1].replace(',', '.')));
  const fechas = [...t.matchAll(/FECHA\s+DE\s+EVALUACI[ÓO]N\D{0,15}(\d{2}\/\d{2}\/\d{4})/gi)].map((m) => m[1]);
  const todasFechas = [...t.matchAll(/(\d{2}\/\d{2}\/\d{4})/g)].map((m) => m[1]);
  const fechaTexto = fechas[fechas.length - 1] ?? todasFechas[todasFechas.length - 1] ?? null;
  const etapaNum = primero(/ETAPA\s+(\d+)/);
  return {
    tipo,
    nit: normalizarNit(primero(/NIT\s*[:\s]*([\d.]{5,13}[.-][\dA-Za-z])/, /\b(\d{6,10}[.-]\d)\b/)) || null,
    contratista: primero(/RAZ[ÓO]N SOCIAL\s+([A-ZÁÉÍÓÚÑ0-9.,&\s]+?)\s+(?:REPRESENTANTE|NIT|DIRECCI[ÓO]N|$)/),
    especialidadTexto: primero(/ESPECIALIDAD A EVALUAR\s+([\dA-ZÁÉÍÓÚÑ.,\s]+?)\s+CELULAR/, /(\d+\.\s*[A-ZÁÉÍÓÚÑ.,\s]+?)\s+CELULAR/),
    frenteTexto: primero(/FRENTE\s+([A-ZÁÉÍÓÚÑ0-9\s]+?)\s+ETAPA/),
    etapa: etapaNum ? `E${Number(etapaNum)}` : null,
    puntaje: puntajes.length && puntajes[0] <= 500 ? puntajes[0] : null,
    fecha: aFechaISO(fechaTexto),
  };
}

// ── Base maestra historica (mismas columnas que el export) ──
const ENC_HISTORICO = {
  especialidad: /^ESPECIALIDADES?$/,
  contratista: /^CONTRATISTA$/,
  nit: /^NIT$/,
  etapa: /^ETAPA$/,
  frente: /^FRENTE$/,
  codigoObra: /^CODIGO DE OBRA$/,
  puntajeEi: /^PUNTAJE E\.?I$/,
  fechaEi: /^FECHA E\.?I$/,
  puntajeEs: /^PUNTAJE E\.?S$/,
  estado: /^ESTADO CONTRATISTA$/,
  puntajeEf: /^PUNTAJE E\.?F$/,
  evaluador: /^EVALUADOR$/,
  cedula: /^CEDULA EVALUADOR$/,
  justEi: /^JUSTIFICACION E\.?I$/,
  justEs: /^JUSTIFICACION E\.?S$/,
  justEf: /^JUSTIFICACION E\.?F$/,
  observaciones: /^OBSERVACIONES$/,
  // CONTRATO (base maestra de SharePoint) o SOLICITUD (el export de Contratación): consecutivo de la solicitud.
  contrato: /^(CONTRATO|SOLICITUD)$/,
};
function analizarHistorico(filas) {
  const iEnc = filas.slice(0, 10).findIndex((f) => f.some((v) => normalizarTexto(v) === 'CONTRATISTA'));
  if (iEnc < 0) return { error: 'No se encontró la fila de encabezado (columna CONTRATISTA)', filas: [] };
  const enc = filas[iEnc].map((v) => normalizarTexto(v));
  const col = Object.fromEntries(Object.entries(ENC_HISTORICO).map(([k, re]) => [k, enc.findIndex((h) => re.test(h))]));
  if (col.puntajeEi < 0 && col.puntajeEs < 0 && col.puntajeEf < 0) return { error: 'No se encontraron columnas de puntaje (PUNTAJE E.I, E.S o E.F)', filas: [] };
  const v = (f, k) => (col[k] >= 0 ? f[col[k]] : null);
  const texto = (f, k) => (celda(v(f, k)) ? String(celda(v(f, k))) : null);
  const resultado = [];
  for (const [n, f] of filas.slice(iEnc + 1).entries()) {
    const contratista = texto(f, 'contratista');
    if (!contratista) continue;
    const estado = normalizarTexto(texto(f, 'estado'));
    resultado.push({
      filaArchivo: iEnc + 2 + n,
      especialidadTexto: texto(f, 'especialidad'),
      contratista,
      nit: normalizarNit(v(f, 'nit')) || null,
      etapa: normalizarEtapa(v(f, 'etapa')),
      frenteTexto: texto(f, 'frente'),
      codigoObra: texto(f, 'codigoObra')?.toUpperCase() ?? null,
      contrato: texto(f, 'contrato'),
      ei: aNumero(v(f, 'puntajeEi')),
      fechaEi: aFechaISO(v(f, 'fechaEi')),
      es: aNumero(v(f, 'puntajeEs')),
      ef: aNumero(v(f, 'puntajeEf')),
      estadoObra: ['ACTIVO', 'SUSPENDIDO', 'INACTIVO'].includes(estado) ? estado : null,
      evaluador: texto(f, 'evaluador'),
      cedula: texto(f, 'cedula')?.replace(/\D/g, '') || null,
      justificacion: { EI: texto(f, 'justEi'), ES: texto(f, 'justEs'), EF: texto(f, 'justEf') },
      observaciones: texto(f, 'observaciones'),
    });
  }
  return { filas: resultado };
}

module.exports = {
  analizarLibroMensual,
  analizarHojaMensual,
  analizarTextoPdf,
  analizarHistorico,
  puntajeMensual,
  aFechaISO,
  aNumero,
  CRITERIOS_MENSUAL,
  COLUMNA_K,
};
