// Áreas solicitantes de las evaluaciones (la EF las pide). Adaptado de la pantalla de Catálogos de la app Evaluaciones (unificación
// 2026-12-02): las especialidades y los frentes ya son los de Contratación, así que aquí solo quedan las áreas.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { areasApi } from '../../../api/evaluaciones.js';
import { useCarga, limpiarOpciones } from '../comunes/hooks.js';
import { mensajeError } from '../comunes/formato.js';
import { Button } from '../../../components/ui/Button.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Field, TextInput } from '../../../components/ui/Field.jsx';
import { EditIconButton, ToggleActivoIconButton } from '../../../components/ui/RowIconButtons.jsx';
import p from '../../../components/ui/Pagina.module.css';

export default function AreasPage() {
  const [filtro, setFiltro] = useState('');
  const [edicion, setEdicion] = useState(null); // { fila | null }
  const { data, error, recargar } = useCarga(() => areasApi.listar(true), []);
  const [errorAccion, setErrorAccion] = useState(null);
  const filas = (data ?? []).filter((f) => !filtro || f.nombre.toLowerCase().includes(filtro.toLowerCase()));

  async function alternar(f) {
    setErrorAccion(null);
    try {
      await areasApi.actualizar(f.id, { activa: !f.activa });
      limpiarOpciones();
      recargar();
    } catch (e) {
      setErrorAccion(mensajeError(e));
    }
  }

  return (
    <>
      <div className={p.header}>
        <div className={p.headerText}>
          <h1 className={p.title}>Áreas solicitantes</h1>
          <p className={p.subtitle}>Las pide la evaluación final. Un área en uso no se borra: se desactiva y deja de ofrecerse.</p>
        </div>
        <div className={p.actions}>
          <Button onClick={() => setEdicion({ fila: null })}>
            <Plus size={16} aria-hidden="true" /> Agregar
          </Button>
        </div>
      </div>
      <section className={p.card}>
        <div className={p.filters}>
          <Field label="Filtrar" className={p.filterWide}>{(a) => <TextInput {...a} type="search" placeholder="Nombre del área" value={filtro} onChange={(e) => setFiltro(e.target.value)} />}</Field>
        </div>
        {(error || errorAccion) && <div className={p.error}>{error?.message ?? errorAccion}</div>}
        <div className={p.tableWrap} data-lenis-prevent>
          <table className={p.table}>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id}>
                  <td>{f.nombre}</td>
                  <td>{f.activa ? <Badge variant="success">Activa</Badge> : <Badge variant="neutral">Inactiva</Badge>}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <EditIconButton label="Editar" onClick={() => setEdicion({ fila: f })} />
                      <ToggleActivoIconButton activo={f.activa} labelActivar="Activar" labelInactivar="Desactivar" onClick={() => alternar(f)} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <EdicionModal
        edicion={edicion}
        onClose={() => setEdicion(null)}
        onGuardado={() => {
          setEdicion(null);
          limpiarOpciones();
          recargar();
        }}
      />
    </>
  );
}

function EdicionModal({ edicion, onClose, onGuardado }) {
  const fila = edicion?.fila;
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState(null);
  const [abiertoCon, setAbiertoCon] = useState(null);
  if (edicion && abiertoCon !== edicion) {
    setAbiertoCon(edicion);
    setError(null);
    setNombre(fila?.nombre ?? '');
  }

  async function guardar() {
    setError(null);
    try {
      if (fila) await areasApi.actualizar(fila.id, { nombre });
      else await areasApi.crear({ nombre });
      onGuardado();
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  return (
    <Modal
      open={Boolean(edicion)}
      onClose={onClose}
      title={fila ? 'Editar área' : 'Agregar área'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={guardar} disabled={nombre.trim().length < 2}>
            Guardar
          </Button>
        </>
      }
    >
      <Field label="Nombre" required>{(a) => <TextInput {...a} value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={120} placeholder="Ej.: Residencia de obra" />}</Field>
      {error && <div className={p.error}>{error}</div>}
    </Modal>
  );
}
