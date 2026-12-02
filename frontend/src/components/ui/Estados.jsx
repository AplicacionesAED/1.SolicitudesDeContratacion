// Estados de una lista: cargando (filas esqueleto que conservan la forma de la tabla) y vacio (con una accion sugerida).
import styles from './Estados.module.css';

export function FilasEsqueleto({ columnas, filas = 6 }) {
  return Array.from({ length: filas }, (_, i) => (
    <tr key={i} aria-hidden="true">
      {Array.from({ length: columnas }, (_, c) => (
        <td key={c}>
          <span className={styles.barra} style={{ width: `${c === 0 ? 40 : 55 + ((i * 7 + c * 13) % 40)}%` }} />
        </td>
      ))}
    </tr>
  ));
}

// `icono`: componente de lucide-react. `accion`: nodo opcional (un boton o enlace).
export function EstadoVacio({ icono: Icono, titulo, texto, accion }) {
  return (
    <div className={styles.vacio}>
      {Icono && (
        <span className={styles.icono}>
          <Icono size={22} strokeWidth={1.6} aria-hidden="true" />
        </span>
      )}
      <p className={styles.titulo}>{titulo}</p>
      {texto && <p className={styles.texto}>{texto}</p>}
      {accion}
    </div>
  );
}
