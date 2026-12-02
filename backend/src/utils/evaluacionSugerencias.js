// Sugerencia del frente al importar evaluaciones (del prototipo de la app Evaluaciones; unificación con Contratación, 2026-12-02).
// Los frentes son los de Contratación: { id, codigo, proyecto, etapa (número o null), nombre }. Es una sugerencia: la
// previsualización la muestra y se puede cambiar antes de aplicar.
const { normalizarTexto } = require('./evaluacionTexto');

// Puntos sobre "frente + etapa": +15 si nombra el proyecto, +15 la etapa, +25 el nombre del frente (salvo General y Urbanismo, que se
// repiten en todos), +40 el código de obra. Gana el de más puntos si tiene al menos 15 y no hay empate.
function sugerirFrente(texto, frentes) {
  const t = normalizarTexto(texto);
  if (!t) return null;
  let mejor = null;
  let empate = false;
  for (const f of frentes) {
    let puntos = 0;
    if (f.proyecto && t.includes(normalizarTexto(f.proyecto))) puntos += 15;
    if (f.etapa != null && new RegExp(`\\bETAPA\\s*${f.etapa}\\b|\\bE${f.etapa}\\b`).test(t)) puntos += 15;
    const nombre = normalizarTexto(f.nombre);
    if (!['GENERAL', 'URBANISMO'].includes(nombre) && nombre.length > 2 && t.includes(nombre)) puntos += 25;
    if (f.codigo && t.includes(f.codigo)) puntos += 40;
    if (puntos < 15) continue;
    if (!mejor || puntos > mejor.puntos) {
      mejor = { frente: f, puntos };
      empate = false;
    } else if (puntos === mejor.puntos) empate = true;
  }
  return mejor && !empate ? mejor : null;
}

module.exports = { sugerirFrente };
