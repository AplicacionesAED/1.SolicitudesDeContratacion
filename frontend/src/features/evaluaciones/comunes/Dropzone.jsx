// Traído de la app Evaluaciones de Contratistas (unificación con Contratación, 2026-12-02).
// Zona para soltar archivos (arrastrar y soltar o elegir). `aceptar`: extensiones (".xlsx,.xls" o ".pdf").
import { useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import s from './Dropzone.module.css';

export function Dropzone({ aceptar, multiple = false, onArchivos, texto, disabled = false }) {
  const [encima, setEncima] = useState(false);
  const ref = useRef(null);
  const extensiones = aceptar.split(',').map((x) => x.trim().toLowerCase());
  const filtrar = (lista) => [...lista].filter((f) => extensiones.some((ext) => f.name.toLowerCase().endsWith(ext)));

  return (
    <div
      className={`${s.zona} ${encima ? s.encima : ''} ${disabled ? s.deshabilitada : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setEncima(true);
      }}
      onDragLeave={() => setEncima(false)}
      onDrop={(e) => {
        e.preventDefault();
        setEncima(false);
        if (disabled) return;
        const archivos = filtrar(e.dataTransfer.files);
        if (archivos.length) onArchivos(multiple ? archivos : [archivos[0]]);
      }}
    >
      <UploadCloud size={28} aria-hidden="true" />
      <p>{texto}</p>
      <button type="button" className={s.boton} disabled={disabled} onClick={() => ref.current?.click()}>
        Elegir archivo{multiple ? 's' : ''}
      </button>
      <span className={s.ayuda}>o arrástralo{multiple ? 's' : ''} aquí · {aceptar}</span>
      <input
        ref={ref}
        type="file"
        accept={aceptar}
        multiple={multiple}
        hidden
        onChange={(e) => {
          const archivos = filtrar(e.target.files);
          if (archivos.length) onArchivos(archivos);
          e.target.value = '';
        }}
      />
    </div>
  );
}
