// Puerto de la sección "Historial de Seguimiento" de (app)/solicitudes/[id]/page.tsx
// (recuperada de git history, commit 5d82ee9, junto con el stepper de
// EstadoTimeline.jsx -- ver el comentario ahí). Es una lista vertical con
// TODAS las entradas del historial (a diferencia del stepper, que solo
// marca los 8 hitos principales), con el estado resultante de cada acción y
// la nota si la tiene. No incluye el rol del usuario que actuó (el original
// sí lo mostraba, `usuario.rol` era un string único en Prisma) -- este
// backend usa `Usuario.roles` como array (Fase 1), y `getById` no trae ese
// campo en el include del historial; se omite en vez de adivinar cuál rol
// mostrar.
import { useState } from 'react';
import { Check, MessageSquare, Send, Undo2 } from 'lucide-react';
import { ACCION_LABELS, ACCION_ESTADO_DESTINO, ESTADO_LABELS } from '../../utils/solicitudes.js';
import { Tabs } from '../../components/ui/Tabs.jsx';
import h from './Historial.module.css';

// ACCION_LABELS.DEVOLVER es fijo ('Devuelta al solicitante') y acá se usa
// como título de la fila. Desde 2026-09-22 el backend puede redirigir el
// destino de un DEVOLVER a PENDIENTE_RESIDENTE_ADMINISTRATIVO (Directa:
// devolver desde Controles-Proyección o Trámite Contratos) -- titular esa
// fila 'Devuelta al solicitante' contradiría el 'Estado resultante' de la
// misma fila. Mismo criterio que `estadoDestino` de abajo: leer el valor
// real `estadoResultante` (que ya sabe qué pasó) en vez del mapa estático.
function accionLabel(entry) {
  if (entry.accion === 'DEVOLVER' && entry.estadoResultante === 'PENDIENTE_RESIDENTE_ADMINISTRATIVO') {
    return 'Devuelta al Residente Administrativo';
  }
  return ACCION_LABELS[entry.accion] ?? entry.accion;
}

// Rediseno 2026-12-02 (mockup "Detalle · Historial"): agrupado por dia, icono de color por tipo de accion, la nota resaltada y
// filtros (Todo / Aprobaciones / Devoluciones / Comentarios).
const TIPO = (accion) => {
  if (['DEVOLVER', 'REVISAR', 'ANULAR'].includes(accion)) return 'negativa';
  if (['COMENTAR', 'CONCEPTO_COMPRAS_OK'].includes(accion)) return 'comentario';
  if (['ENVIAR', 'REENVIAR'].includes(accion)) return 'envio';
  return 'aprobacion';
};
const ICONO = { negativa: Undo2, comentario: MessageSquare, envio: Send, aprobacion: Check };
const FILTROS = [
  { key: 'todo', label: 'Todo', test: () => true },
  { key: 'aprobacion', label: 'Aprobaciones', test: (e) => TIPO(e.accion) === 'aprobacion' },
  { key: 'negativa', label: 'Devoluciones', test: (e) => TIPO(e.accion) === 'negativa' },
  { key: 'comentario', label: 'Comentarios', test: (e) => TIPO(e.accion) === 'comentario' },
];

const diaDe = (fecha) => {
  const f = new Date(fecha);
  const hoy = new Date();
  const ayer = new Date(Date.now() - 86400000);
  const mismo = (a, b) => a.toDateString() === b.toDateString();
  if (mismo(f, hoy)) return 'Hoy';
  if (mismo(f, ayer)) return 'Ayer';
  return f.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric' }).replace(/ de /g, ' ');
};
const horaDe = (fecha) => new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' }).format(new Date(fecha));

export function HistorialSeguimiento({ historial = [] }) {
  const [filtro, setFiltro] = useState('todo');
  const actual = FILTROS.find((f) => f.key === filtro) ?? FILTROS[0];
  const visibles = historial.filter(actual.test);
  const grupos = [];
  visibles.forEach((e) => {
    const dia = diaDe(e.fecha);
    const g = grupos[grupos.length - 1];
    if (g && g.dia === dia) g.entradas.push(e);
    else grupos.push({ dia, entradas: [e] });
  });

  return (
    <section className={h.tarjeta}>
      <div className={h.cabeza}>
        <div>
          <h2 className={h.titulo}>Historial de seguimiento</h2>
          <p className={h.ayuda}>Cada paso, quién lo dio y lo que escribió. Lo más reciente arriba.</p>
        </div>
        {historial.length > 0 && (
          <Tabs
            ariaLabel="Filtrar historial"
            value={filtro}
            onChange={setFiltro}
            tabs={FILTROS.map((f) => ({ key: f.key, label: f.label, badge: historial.filter(f.test).length }))}
          />
        )}
      </div>
      {historial.length === 0 && <p className={h.ayuda}>Sin registros en el historial.</p>}
      {historial.length > 0 && visibles.length === 0 && <p className={h.ayuda}>Nada de este tipo todavía.</p>}
      {grupos.map((g) => (
        <div key={g.dia}>
          <p className={h.dia}>{g.dia}</p>
          <ol className={h.lista}>
            {g.entradas.map((entry) => {
              const tipo = TIPO(entry.accion);
              const Icono = ICONO[tipo];
              // Preferir el estado REAL ya persistido (con cualquier desvío condicional de workflow_desvios ya aplicado) -- el
              // mapa estático solo queda como fallback para filas de historial creadas antes de que este campo existiera. Ver
              // el comentario de la migración `20260918160000-add-estado-resultante-historial.js`.
              const estadoDestino = entry.estadoResultante ?? ACCION_ESTADO_DESTINO[entry.accion];
              return (
                <li key={entry.id} className={h.item}>
                  <span className={`${h.icono} ${h[`icono_${tipo}`]}`} aria-hidden="true">
                    <Icono size={16} strokeWidth={2} />
                  </span>
                  <div className={h.cuerpo}>
                    <div className={h.fila}>
                      <strong>{accionLabel(entry)}</strong>
                      <span className={h.hora}>{horaDe(entry.fecha)}</span>
                    </div>
                    {entry.usuario?.nombre && <p className={h.quien}>{[entry.usuario.nombre, entry.usuario.cargo].filter(Boolean).join(' · ')}</p>}
                    {entry.nota && <p className={`${h.nota} ${h[`nota_${tipo}`]}`}>“{entry.nota}”</p>}
                    {estadoDestino && (
                      <p className={h.estado}>
                        Estado resultante: <strong>{ESTADO_LABELS[estadoDestino] ?? estadoDestino}</strong>
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </section>
  );
}
