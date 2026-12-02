// Traído de la app Evaluaciones de Contratistas (unificación con Contratación, 2026-12-02).
// Piezas visuales del dominio: semaforo de puntaje, tipo de evaluacion y estados.
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge.jsx';
import { ESTADOS_EVALUACION, TIPOS, puntaje as fmtPuntaje } from './formato.js';
import styles from './dominio.module.css';

// Banda del semaforo (llega del backend: { clave, nombre, color }).
export function BandaBadge({ banda, corto = false }) {
  if (!banda) return <span className={styles.sinDato}>Sin dato</span>;
  return (
    <span className={styles.banda} style={{ '--banda': banda.color }} title={banda.nombre}>
      <span className={styles.bandaPunto} aria-hidden="true" />
      {corto ? banda.nombre.split(' ')[0] : banda.nombre}
    </span>
  );
}

// Puntaje con su color de banda.
export function Puntaje({ valor, banda, grande = false }) {
  if (valor === null || valor === undefined) return <span className={styles.sinDato}>—</span>;
  return (
    <span className={`${styles.puntaje} ${grande ? styles.puntajeGrande : ''}`} style={{ '--banda': banda?.color ?? 'var(--color-ink)' }}>
      {fmtPuntaje(valor)}
      {grande && <small> / 500</small>}
    </span>
  );
}

export function TipoBadge({ tipo }) {
  const t = TIPOS[tipo];
  if (!t) return null;
  return (
    <span className={styles.tipo} style={{ '--tipo': t.color }} title={t.nombre}>
      {t.corto}
    </span>
  );
}

export function EstadoEvaluacion({ estado }) {
  const e = ESTADOS_EVALUACION[estado];
  return e ? <Badge variant={e.variante}>{e.texto}</Badge> : null;
}

// Dos letras para el avatar de una compañia o persona.
export const iniciales = (nombre = '') =>
  (nombre ?? '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0])
    .join('')
    .toUpperCase();

// Puntaje con barra (0 a 500) del color de su banda: asi se compara de un vistazo en las listas.
export function PuntajeBarra({ valor, banda, to, onClick }) {
  if (valor === null || valor === undefined) return <span className={styles.sinDato}>—</span>;
  const numero = to ? (
    <Link to={to} className={styles.barraNumero} onClick={onClick}>
      {fmtPuntaje(valor)}
    </Link>
  ) : (
    <span className={styles.barraNumero}>{fmtPuntaje(valor)}</span>
  );
  return (
    <span className={styles.puntajeBarra} title={banda?.nombre}>
      {numero}
      <span className={styles.barra} aria-hidden="true">
        <span style={{ width: `${Math.min(100, (Number(valor) / 500) * 100)}%`, background: banda?.color ?? 'var(--color-ink)' }} />
      </span>
    </span>
  );
}

// Tipo de evaluacion como cuadro de 36 px (primera celda de las listas): EI azul claro, ES gris, EF oscuro.
export function TipoChip({ tipo }) {
  const t = TIPOS[tipo];
  if (!t) return null;
  return (
    <span className={`${styles.tipoChip} ${styles[`tipoChip${tipo}`] ?? ''}`} title={t.nombre}>
      {t.corto}
    </span>
  );
}
