// Buscador del encabezado (Ctrl K): solicitudes (por consecutivo, contratista, NIT o solicitante) y terceros (por razon social o
// NIT) que la persona puede ver. Las listas se piden una vez, al enfocar la caja, y se filtran aqui.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, FileText, Search } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext.jsx';
import { usuarioTienePermiso } from '../../utils/permisos.js';
import { listSolicitudes } from '../../api/solicitudes.js';
import { listTerceros } from '../../api/terceros.js';
import styles from './Topbar.module.css';

const sinTildes = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const soloDigitos = (t) => String(t ?? '').replace(/\D/g, '');

export function Buscador() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [fuentes, setFuentes] = useState(null);
  const ref = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const atajo = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', atajo);
    return () => window.removeEventListener('keydown', atajo);
  }, []);

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => ref.current && !ref.current.contains(e.target) && setAbierto(false);
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierto]);

  function cargar() {
    if (fuentes) return;
    setFuentes({ solicitudes: [], terceros: [] });
    const verSolicitudes = usuarioTienePermiso(usuario, ['ver_solicitudes_directas', 'ver_solicitudes_indirectas']);
    const verTerceros = usuarioTienePermiso(usuario, 'ver_terceros');
    Promise.all([
      verSolicitudes ? listSolicitudes().then((r) => r.data ?? []).catch(() => []) : [],
      verTerceros ? listTerceros().then((r) => r.data ?? []).catch(() => []) : [],
    ]).then(([solicitudes, terceros]) => setFuentes({ solicitudes, terceros }));
  }

  const q = sinTildes(texto.trim());
  const digitos = soloDigitos(texto);
  const coincide = (campos, nit) => q.length >= 2 && (sinTildes(campos).includes(q) || (digitos.length >= 4 && soloDigitos(nit).includes(digitos)));
  const solicitudes = (fuentes?.solicitudes ?? []).filter((s) => coincide(`${s.consecutivo} ${s.tercero?.razonSocial ?? s.terceroNombre ?? ''} ${s.solicitante?.nombre ?? ''}`, s.tercero?.nit)).slice(0, 6);
  const terceros = (fuentes?.terceros ?? []).filter((t) => coincide(`${t.razonSocial} ${t.nit}`, t.nit)).slice(0, 4);
  const hay = solicitudes.length + terceros.length > 0;

  const ir = (ruta) => {
    setAbierto(false);
    setTexto('');
    inputRef.current?.blur();
    navigate(ruta);
  };

  return (
    <div ref={ref} className={styles.buscador}>
      <label className={styles.caja}>
        <Search size={16} strokeWidth={2} aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          aria-label="Buscar solicitud, contratista o NIT"
          placeholder="Buscar solicitud, contratista o NIT…"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAbierto(true);
          }}
          onFocus={() => {
            cargar();
            setAbierto(true);
          }}
          onKeyDown={(e) => e.key === 'Escape' && (setAbierto(false), e.currentTarget.blur())}
        />
        <kbd className={styles.atajo}>Ctrl K</kbd>
      </label>
      {abierto && q.length >= 2 && (
        <div className={styles.resultados} role="listbox" aria-label="Resultados">
          {!hay && <p className={styles.vacio}>Sin resultados para “{texto.trim()}”.</p>}
          {solicitudes.map((s) => (
            <button key={`s${s.id}`} type="button" role="option" aria-selected="false" className={styles.resultado} onClick={() => ir(`/solicitudes/${s.id}`)}>
              <span className={styles.resultadoIcono}>
                <FileText size={16} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span className={styles.avisoTexto}>
                <strong>{s.consecutivo ?? 'Borrador'}</strong>
                <span>{s.tercero?.razonSocial ?? s.terceroNombre ?? 'sin contratista'}</span>
              </span>
            </button>
          ))}
          {terceros.map((t) => (
            <button key={`t${t.id}`} type="button" role="option" aria-selected="false" className={styles.resultado} onClick={() => ir(`/terceros/${t.id}`)}>
              <span className={styles.resultadoIcono}>
                <Building2 size={16} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span className={styles.avisoTexto}>
                <strong>{t.razonSocial}</strong>
                <span>Tercero · NIT {t.nit}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
