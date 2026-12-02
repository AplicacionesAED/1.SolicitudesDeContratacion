// Traído de la app Evaluaciones de Contratistas (unificación con Contratación, 2026-12-02).
// Piezas de tabla compartidas: encabezado ordenable (el orden vive en la URL: ?orden=&dir=), celda de texto en una linea con el valor
// completo al pasar el mouse, menu desplegable de acciones por fila y bloque de filtros con "Mas filtros".
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { SortHeader } from '../../../components/ui/SortHeader.jsx';
import s from './tabla.module.css';

// Orden en la URL. `porDefecto`: { orden, dir }. Un clic en otra columna ordena por ella (con su sentido natural); otro clic invierte.
export function useOrden(params, setParams, porDefecto, sentidoNatural = {}) {
  const orden = params.get('orden') || porDefecto.orden;
  const dir = params.get('dir') || (params.get('orden') ? sentidoNatural[orden] ?? 'asc' : porDefecto.dir);
  function ordenar(col) {
    const n = new URLSearchParams(params);
    const nuevoDir = col === orden ? (dir === 'asc' ? 'desc' : 'asc') : sentidoNatural[col] ?? 'asc';
    n.set('orden', col);
    n.set('dir', nuevoDir);
    n.delete('page');
    setParams(n, { replace: true });
  }
  return { orden, dir, ordenar };
}

// Encabezado ordenable con el SortHeader de la familia AED (flechas ▲ ▼ ⇅).
export function Th({ children, col, orden, className = '', align = 'left', title, style }) {
  const clase = `${className} ${align === 'right' ? s.derecha : ''}`;
  if (!col || !orden) return <th className={clase} title={title} style={style}>{children}</th>;
  const activo = orden.orden === col;
  return (
    <th className={clase} aria-sort={activo ? (orden.dir === 'asc' ? 'ascending' : 'descending') : undefined} title={title} style={style}>
      <SortHeader label={children} sortKey={col} sort={{ key: orden.orden, direction: orden.dir }} onSort={orden.ordenar} align={align} />
    </th>
  );
}

// Texto en una linea; el valor completo como tooltip.
export function Una({ children, titulo, ancho, className = '' }) {
  return (
    <span className={`${s.una} ${className}`} title={titulo ?? (typeof children === 'string' ? children : undefined)} style={ancho ? { maxWidth: ancho } : undefined}>
      {children}
    </span>
  );
}

// Boton con menu desplegable. `opciones`: [{ texto, detalle?, onClick | href }].
// El panel es `position: fixed` (calculado desde el boton) para que no lo recorte una tabla con su propio scroll.
export function Menu({ etiqueta, opciones, variante = 'secundario' }) {
  const [pos, setPos] = useState(null); // null = cerrado
  const abierto = Boolean(pos);
  const ref = useRef(null);
  const botonRef = useRef(null);
  const setAbierto = (v) => {
    const abrir = typeof v === 'function' ? v(abierto) : v;
    if (!abrir) return setPos(null);
    const r = botonRef.current.getBoundingClientRect();
    const alto = 64 * opciones.length + 10;
    const arriba = r.bottom + alto > window.innerHeight - 8;
    setPos({ right: Math.max(8, window.innerWidth - r.right), ...(arriba ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) });
  };
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => ref.current && !ref.current.contains(e.target) && setPos(null);
    const cerrar = () => setPos(null);
    const esc = (e) => e.key === 'Escape' && setPos(null);
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', esc);
    window.addEventListener('resize', cerrar);
    document.addEventListener('scroll', cerrar, true);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('resize', cerrar);
      document.removeEventListener('scroll', cerrar, true);
    };
  }, [abierto]);
  return (
    <div ref={ref} className={s.menu} onClick={(e) => e.stopPropagation()}>
      <button ref={botonRef} type="button" className={`${s.menuBoton} ${variante === 'primario' ? s.menuPrimario : ''}`} aria-haspopup="menu" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
        {etiqueta} <ChevronDown size={14} aria-hidden="true" />
      </button>
      {abierto && (
        <div className={s.menuPanel} role="menu" style={pos}>
          {opciones.map((o) =>
            o.href ? (
              <a key={o.texto} role="menuitem" href={o.href} className={s.menuItem} onClick={(e) => { if (o.onClick) { e.preventDefault(); o.onClick(); } setAbierto(false); }}>
                <strong>{o.texto}</strong>
                {o.detalle && <small>{o.detalle}</small>}
              </a>
            ) : (
              <button key={o.texto} type="button" role="menuitem" className={s.menuItem} onClick={() => { setAbierto(false); o.onClick(); }}>
                <strong>{o.texto}</strong>
                {o.detalle && <small>{o.detalle}</small>}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}

// Filtros: los principales siempre visibles; el resto detras de "Mas filtros" (se abre solo si alguno esta en uso).
export function Filtros({ principales, mas, activosMas = 0, acciones }) {
  const [abierto, setAbierto] = useState(activosMas > 0);
  return (
    <div className={s.filtros}>
      <div className={s.filtrosFila}>
        {principales}
        {mas && (
          <button type="button" className={`${s.masFiltros} ${abierto ? s.masAbierto : ''}`} aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
            <SlidersHorizontal size={15} aria-hidden="true" /> Más filtros{activosMas > 0 && <span className={s.contador}>{activosMas}</span>}
          </button>
        )}
        {acciones}
      </div>
      {mas && abierto && <div className={s.filtrosMas}>{mas}</div>}
    </div>
  );
}
