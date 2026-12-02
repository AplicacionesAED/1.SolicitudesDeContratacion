// Fila de un criterio en el formulario (mockup 2026-12): nombre, "norma · pesa N % · puntos" y a la derecha un boton cuadrado por nivel
// (el elegido en azul primario) y "No aplica" con borde punteado. La descripcion del criterio, el significado del nivel elegido y la
// aclaracion van en un panel que se abre con el icono o solo cuando hace falta (N/A o calificacion baja).
import { useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import { nivelesDe, NA } from './comunes/puntaje.js';
import { puntaje as fmtPuntaje } from './comunes/formato.js';
import s from './CriterioCard.module.css';

// "Critico: calidad inaceptable" -> { corto: 'Critico', detalle: 'calidad inaceptable' }; "Siempre (100%)" -> { 'Siempre', '100%' }.
export function partirNivel(texto) {
  const t = String(texto ?? '').trim();
  const dosPuntos = t.indexOf(':');
  if (dosPuntos > 0) return { corto: t.slice(0, dosPuntos).trim(), detalle: t.slice(dosPuntos + 1).trim() };
  const parentesis = /^(.*?)\s*\((.+)\)$/.exec(t);
  if (parentesis) return { corto: parentesis[1], detalle: parentesis[2] };
  return /^\d+$/.test(t) ? { corto: '', detalle: '' } : { corto: t, detalle: '' };
}

const pct = (n) => `${Math.round(n * 1000) / 10} %`;

export function CriterioCard({ criterio, respuesta, detalle, deshabilitado, faltante, onResponder }) {
  const [abrirAclaracion, setAbrirAclaracion] = useState(false);
  const niveles = [...nivelesDe(criterio)].sort((a, b) => a.valor - b.valor);
  const valor = respuesta?.valor ?? null;
  const respondido = valor !== null && valor !== undefined;
  const esNa = valor === NA;
  const bajo = respondido && !esNa && valor <= (criterio.escala === 'frecuencia' ? 1 : 2);
  const pideAclaracion = esNa || bajo;
  const mostrarPanel = pideAclaracion || abrirAclaracion || Boolean(respuesta?.aclaracion);
  const nivelElegido = niveles.find((n) => n.valor === valor);
  const pesoAjustado = detalle?.pesoAjustado ?? 0;

  const puntos = esNa
    ? 'no aplica: su peso se reparte'
    : respondido
      ? `${fmtPuntaje(detalle?.puntos)} de ${fmtPuntaje(pesoAjustado * 500)} puntos`
      : 'sin calificar';

  return (
    <li className={`${s.fila} ${faltante ? s.falta : ''}`}>
      <div className={s.linea}>
        <div className={s.titulo}>
          <strong title={criterio.descripcion || undefined}>{criterio.nombre}</strong>
          <span className={s.meta}>
            {[criterio.norma, `pesa ${pct(Number(criterio.peso))}`, puntos].filter(Boolean).join(' · ')}
          </span>
        </div>
        <div className={s.botones} role="radiogroup" aria-label={`Calificación de ${criterio.nombre}`}>
          {niveles.map((n) => (
            <button
              key={n.valor}
              type="button"
              role="radio"
              aria-checked={valor === n.valor}
              disabled={deshabilitado}
              className={`${s.nivel} ${valor === n.valor ? s.elegido : ''}`}
              title={n.texto}
              onClick={() => onResponder({ valor: n.valor })}
            >
              {n.valor}
            </button>
          ))}
          <button type="button" role="radio" aria-checked={esNa} disabled={deshabilitado} className={`${s.na} ${esNa ? s.naElegido : ''}`} onClick={() => onResponder({ valor: NA })}>
            No aplica
          </button>
          <button
            type="button"
            className={`${s.nota} ${mostrarPanel ? s.notaAbierta : ''} ${respuesta?.aclaracion ? s.notaConTexto : ''}`}
            aria-expanded={mostrarPanel}
            aria-label={`Aclaración de ${criterio.nombre}`}
            title={pideAclaracion ? 'La aclaración es necesaria' : mostrarPanel ? 'Ocultar aclaración' : 'Agregar aclaración'}
            disabled={pideAclaracion || Boolean(respuesta?.aclaracion)}
            onClick={() => setAbrirAclaracion((v) => !v)}
          >
            <MessageSquareText size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      {mostrarPanel && (
        <div className={s.panel}>
          {criterio.descripcion && <p className={s.descripcion}>{criterio.descripcion}</p>}
          {nivelElegido && partirNivel(nivelElegido.texto).detalle && (
            <p className={s.descripcion}>
              <strong>{nivelElegido.valor} {partirNivel(nivelElegido.texto).corto}</strong> · {partirNivel(nivelElegido.texto).detalle}
            </p>
          )}
          <label className={s.aclaracion}>
            <span className={pideAclaracion ? s.aclaracionPide : ''}>{esNa ? 'Explica por qué no aplica' : bajo ? 'Describe el hallazgo que justifica la calificación' : 'Aclaración'}</span>
            <textarea
              rows={2}
              value={respuesta?.aclaracion ?? ''}
              disabled={deshabilitado}
              maxLength={2000}
              className={pideAclaracion && !respuesta?.aclaracion ? s.textareaPide : ''}
              onChange={(e) => onResponder({ aclaracion: e.target.value })}
            />
          </label>
        </div>
      )}
    </li>
  );
}
