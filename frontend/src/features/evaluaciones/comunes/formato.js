// Traído de la app Evaluaciones de Contratistas (unificación con Contratación, 2026-12-02).
// Formatos de presentacion (fechas, dinero, puntajes) y textos de los codigos del dominio.

// 'YYYY-MM-DD' -> 'dd/mm/aaaa' sin pasar por Date (evita correr el dia por zona horaria).
export function fecha(iso) {
  if (!iso) return '—';
  const [a, m, d] = String(iso).slice(0, 10).split('-');
  return d && m && a ? `${d}/${m}/${a}` : '—';
}

export function fechaHora(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const mesCorto = (yyyyMm) => {
  const [a, m] = String(yyyyMm).split('-');
  return `${MESES[Number(m) - 1]} ${a?.slice(2)}`;
};

export function hoyISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export const moneda = (v) => (v === null || v === undefined ? '—' : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(v));
export const puntaje = (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
export const nit = (v) => (v ? String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '—');

export const TIPOS = {
  EI: { corto: 'EI', nombre: 'Evaluación inicial', color: '#1c8c7c' },
  ES: { corto: 'ES', nombre: 'Evaluación de seguimiento', color: '#2f6690' },
  EF: { corto: 'EF', nombre: 'Evaluación final', color: '#0f2f4c' },
};

export const ESTADOS_EVALUACION = {
  BORRADOR: { texto: 'Borrador', variante: 'neutral' },
  FINALIZADA: { texto: 'Finalizada', variante: 'success' },
  ANULADA: { texto: 'Anulada', variante: 'danger' },
};

export const ORIGENES = {
  FORMULARIO: 'Formulario',
  IMPORT_EXCEL: 'Informe mensual (Excel)',
  IMPORT_PDF: 'PDF importado',
  IMPORT_HISTORICO: 'Base histórica',
};

export const ESTADOS_OBRA = { ACTIVO: 'Activo', SUSPENDIDO: 'Suspendido', INACTIVO: 'Inactivo' };
export const ESTADOS_CONTRATO = { VIGENTE: 'Vigente', SUSPENDIDO: 'Suspendido', TERMINADO: 'Terminado' };
export const ESTADOS_EVAL_CONTRATO = {
  SIN_EVALUAR: { texto: 'Sin evaluar', variante: 'warning' },
  CON_SEGUIMIENTO: { texto: 'Con seguimiento', variante: 'info' },
  CERRADO: { texto: 'Evaluación final', variante: 'success' },
};
export const VENCIMIENTO_EI = {
  VIGENTE: { texto: 'Vigente', variante: 'success' },
  POR_VENCER: { texto: 'Por vencer', variante: 'warning' },
  VENCIDA: { texto: 'Vencida', variante: 'danger' },
  SIN_EI: { texto: 'Sin EI', variante: 'neutral' },
};
export const BANDAS_LISTA = [
  { clave: 'MUY_CONFIABLE', nombre: 'Muy confiable', color: '#12b76a' },
  { clave: 'CONFIABLE', nombre: 'Confiable', color: '#3ccb7f' },
  { clave: 'ACEPTABLE', nombre: 'Aceptable con acciones', color: '#f79009' },
  { clave: 'CRITICO', nombre: 'Crítico / no conforme', color: '#d92d20' },
];

// Mensaje legible de un error de la API (con la lista de faltantes si viene).
export function mensajeError(err) {
  const faltantes = err?.details?.faltantes;
  return faltantes?.length ? `${err.message}: ${faltantes.join('; ')}` : err?.message ?? 'Ocurrió un error';
}

// ---------- Rediseño 2026-12-02: nombres y fechas como en los mockups ----------

// Siglas y partículas de razones sociales que se dejan como van ("S.A", "SAS", "de", "y").
const SIGLAS = new Set(['SA', 'S.A', 'S.A.', 'SAS', 'S.A.S', 'S.A.S.', 'LTDA', 'LTDA.', 'EU', 'E.U', 'E.U.', 'SCA', 'S.C.A', 'CI', 'C.I', 'C.I.', 'ESP', 'E.S.P', 'E.S.P.', 'PH', 'P.H', 'P.H.', 'NIT', 'ISO', 'SGC', 'SST', 'ARL']);
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'en', 'el']);
// Las razones sociales vienen en MAYÚSCULAS de la base: se muestran como nombre propio ("INDUSTRIAS PROMAR S.A" ->
// "Industrias Promar S.A"). Si ya trae minúsculas se deja igual (alguien lo escribió a propósito). Solo al mostrar.
export function nombrePropio(texto) {
  if (!texto) return texto ?? '';
  const t = String(texto).trim();
  if (t !== t.toUpperCase()) return t;
  return t
    .split(/\s+/)
    .map((p, i) => {
      if (SIGLAS.has(p)) return p;
      const min = p.toLocaleLowerCase('es-CO');
      if (i > 0 && PARTICULAS.has(min)) return min;
      return min.replace(/(^|[-/(])(\p{L})/gu, (_, sep, l) => sep + l.toLocaleUpperCase('es-CO'));
    })
    .join(' ');
}

const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const partes = (iso) => {
  const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return a && m && d ? { a, m, d } : null;
};

// "26 de octubre" (o "26 de octubre de 2027" si no es de este año).
export function fechaLarga(iso, { conAnio = false } = {}) {
  const p = iso && partes(iso);
  if (!p) return '—';
  const anio = conAnio || p.a !== Number(hoyISO().slice(0, 4)) ? ` de ${p.a}` : '';
  return `${p.d} de ${MESES_LARGOS[p.m - 1]}${anio}`;
}

// "26 oct 2025".
export function fechaCorta(iso) {
  const p = iso && partes(iso);
  return p ? `${p.d} ${MESES[p.m - 1]} ${p.a}` : '—';
}

// "Hoy", "Ayer", "Hace 11 días", "Hace 3 semanas", "Hace 2 meses", "Hace 1 año" (fechas pasadas, por día).
export function haceTiempo(iso) {
  const p = iso && partes(iso);
  if (!p) return '—';
  const h = partes(hoyISO());
  const dias = Math.round((Date.UTC(h.a, h.m - 1, h.d) - Date.UTC(p.a, p.m - 1, p.d)) / 86400000);
  if (dias <= 0) return 'Hoy';
  if (dias === 1) return 'Ayer';
  if (dias < 14) return `Hace ${dias} días`;
  if (dias < 45) return `Hace ${Math.round(dias / 7)} semanas`;
  if (dias < 365) {
    const meses = Math.round(dias / 30);
    return `Hace ${meses} ${meses === 1 ? 'mes' : 'meses'}`;
  }
  const anios = Math.floor(dias / 365);
  return `Hace ${anios} ${anios === 1 ? 'año' : 'años'}`;
}
