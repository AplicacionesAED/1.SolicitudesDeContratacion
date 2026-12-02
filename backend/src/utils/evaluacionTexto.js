// Traído de la app Evaluaciones de Contratistas (unificación con Contratación, 2026-12-02).
// Normalizacion de textos para comparar nombres, NIT y encabezados de archivos.

// NIT sin puntos, espacios ni digito de verificacion: "900.123.456-1" -> "900123456". Así se compara la compañía entre evaluaciones.
function normalizarNit(valor) {
  if (valor === null || valor === undefined) return '';
  const texto = String(valor).trim();
  const base = texto.includes('-') ? texto.slice(0, texto.lastIndexOf('-')) : texto;
  return base.replace(/\D/g, '');
}

// Mayusculas, sin tildes y con espacios simples: para comparar nombres y encabezados.
function normalizarTexto(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Solo letras y numeros (para comparar razones sociales con distinta puntuacion).
const clave = (valor) => normalizarTexto(valor).replace(/[^A-Z0-9]/g, '');

// Razon social sin el tipo de sociedad al final ("CONSTRUCTORA ABC S.A.S." -> "CONSTRUCTORAABC").
function nucleoRazonSocial(valor) {
  return normalizarTexto(valor)
    .replace(/[.,]/g, '')
    .replace(/\s+(S\s?A\s?S|S\s?A|LTDA|LIMITADA|E\s?U|E\s?S\s?T|SAS|SA|EU)$/i, '')
    .replace(/[^A-Z0-9]/g, '');
}

// Etapa en un solo formato: "E3", "3", "ETAPA 3" -> "E3".
function normalizarEtapa(valor) {
  const m = /(\d+)/.exec(String(valor ?? ''));
  return m ? `E${Number(m[1])}` : null;
}

module.exports = { normalizarNit, normalizarTexto, clave, nucleoRazonSocial, normalizarEtapa };
