// Traído de la app Evaluaciones de Contratistas (unificación con Contratación, 2026-12-02).
// COPIA de backend/src/utils/evaluacionPuntaje.js (mantener iguales).
// COPIA de backend/src/utils/puntaje.js (alla en CommonJS). Mantener las dos iguales.
// Calculo del puntaje de una evaluacion (escala de 500) y su banda de semaforo. COPIA en frontend/src/utils/puntaje.js (allí como modulo ES)
// (el formulario lo muestra en vivo); el backend recalcula siempre al guardar y no confia en el puntaje que manda el navegador.
//
// Formula (igual a la del prototipo para los tres formatos): cada criterio respondido aporta (valor / maximo de su escala) * (peso /
// suma de pesos de los criterios respondidos) * 500. "No aplica" (NA) saca el criterio y su peso se reparte en proporcion entre los
// demas. En EI (escala 0-5) esto da lo mismo que el prototipo: sum(valor * peso%).

const ESCALAS = {
  // EI: 0 es una respuesta valida ("No cumple"), no "sin responder".
  cero_cinco: {
    max: 5,
    niveles: [
      { valor: 0, texto: 'No cumple' },
      { valor: 1, texto: '1' },
      { valor: 2, texto: '2' },
      { valor: 3, texto: '3' },
      { valor: 4, texto: '4' },
      { valor: 5, texto: 'Cumple totalmente' },
    ],
  },
  uno_cinco: {
    max: 5,
    niveles: [
      { valor: 1, texto: 'Crítico' },
      { valor: 2, texto: 'Deficiente' },
      { valor: 3, texto: 'Aceptable' },
      { valor: 4, texto: 'Bueno' },
      { valor: 5, texto: 'Excelente' },
    ],
  },
  frecuencia: {
    max: 4,
    niveles: [
      { valor: 4, texto: 'Siempre (100%)' },
      { valor: 3, texto: 'Casi siempre (60%–99%)' },
      { valor: 2, texto: 'Casi nunca (40%–59%)' },
      { valor: 1, texto: 'Nunca (0%–39%)' },
    ],
  },
};

const NA = 'NA';

// Niveles de un criterio: los propios (rubrica) o los de su escala.
function nivelesDe(criterio) {
  return criterio.niveles?.length ? criterio.niveles : ESCALAS[criterio.escala]?.niveles ?? [];
}

function valorValido(criterio, valor) {
  if (valor === NA) return true;
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return false;
  return nivelesDe(criterio).some((n) => n.valor === valor);
}

const redondear1 = (n) => Math.round(n * 10) / 10;

// respuestas: { [criterio.id]: numero | 'NA' | null }. Devuelve el total (1 decimal), el detalle por criterio y los faltantes.
function calcularPuntaje(criterios, respuestas = {}) {
  const faltantes = [];
  const respondidos = [];
  for (const c of criterios) {
    const v = respuestas[c.id];
    if (v === undefined || v === null || v === '') faltantes.push(c.id);
    else if (v !== NA) respondidos.push(c);
  }
  const sumaPesos = respondidos.reduce((s, c) => s + Number(c.peso), 0);
  let total = 0;
  const detalle = criterios.map((c) => {
    const v = respuestas[c.id];
    if (v === NA || v === undefined || v === null || v === '' || sumaPesos === 0) {
      return { id: c.id, valor: v ?? null, pesoAjustado: 0, puntos: 0 };
    }
    const pesoAjustado = Number(c.peso) / sumaPesos;
    const puntos = (Number(v) / ESCALAS[c.escala].max) * pesoAjustado * 500;
    total += puntos;
    return { id: c.id, valor: v, pesoAjustado, puntos: redondear1(puntos) };
  });
  return { total: redondear1(total), detalle, faltantes, sinCriteriosAplicables: respondidos.length === 0 };
}

// Bandas por defecto (prototipo). Las reales salen de los parametros del sistema (Configuracion > Parametros).
const BANDAS_DEFECTO = { muyConfiable: 400, confiable: 321, aceptable: 251 };

const BANDAS = {
  MUY_CONFIABLE: { clave: 'MUY_CONFIABLE', nombre: 'Muy confiable', color: '#12b76a', tono: 'ok' },
  CONFIABLE: { clave: 'CONFIABLE', nombre: 'Confiable', color: '#3ccb7f', tono: 'warn' },
  ACEPTABLE: { clave: 'ACEPTABLE', nombre: 'Aceptable con acciones', color: '#f79009', tono: 'risk' },
  CRITICO: { clave: 'CRITICO', nombre: 'Crítico / no conforme', color: '#d92d20', tono: 'bad' },
};

function bandaDe(puntaje, cortes = BANDAS_DEFECTO) {
  if (puntaje === null || puntaje === undefined || Number.isNaN(Number(puntaje))) return null;
  const n = Number(puntaje);
  if (n >= cortes.muyConfiable) return BANDAS.MUY_CONFIABLE;
  if (n >= cortes.confiable) return BANDAS.CONFIABLE;
  if (n >= cortes.aceptable) return BANDAS.ACEPTABLE;
  return BANDAS.CRITICO;
}

export { ESCALAS, NA, BANDAS, BANDAS_DEFECTO, nivelesDe, valorValido, calcularPuntaje, bandaDe };
