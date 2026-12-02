// Corregir una evaluación importada (revisión de OpenProject, HU-34: "debe quedar la función de edición para que puedan corregir un
// dato de lectura errónea"). Tercero, puntaje y fecha (mismo año del consecutivo), con motivo; queda en el historial.
import { useState } from 'react';
import { evaluacionesApi } from '../../api/evaluaciones.js';
import { Button } from '../../components/ui/Button.jsx';
import { Combobox } from '../../components/ui/Combobox.jsx';
import { Field, Textarea, TextInput } from '../../components/ui/Field.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { useOpciones } from './comunes/hooks.js';
import { hoyISO, mensajeError, nit } from './comunes/formato.js';
import p from '../../components/ui/Pagina.module.css';

export function CorregirImportadaModal({ evaluacion, abierto, onCerrar, onGuardado }) {
  const opciones = useOpciones();
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  if (abierto && !form) setForm({ terceroId: evaluacion.tercero?.id ?? null, puntaje: evaluacion.puntaje ?? '', fecha: evaluacion.fecha, motivo: '' });
  if (!abierto && form) setForm(null);
  const anio = String(evaluacion.fecha).slice(0, 4);

  async function guardar() {
    setError(null);
    setGuardando(true);
    try {
      await evaluacionesApi.corregirImportada(evaluacion.id, { terceroId: form.terceroId ?? undefined, puntaje: form.puntaje === '' ? undefined : Number(form.puntaje), fecha: form.fecha, motivo: form.motivo });
      onGuardado();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal
      open={abierto}
      onClose={onCerrar}
      title="Corregir datos importados"
      footer={
        <>
          <Button variant="secondary" onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Button>
          <Button onClick={guardar} disabled={guardando || !form || form.motivo.trim().length < 5 || !form.terceroId}>
            {guardando ? 'Guardando…' : 'Guardar corrección'}
          </Button>
        </>
      }
    >
      {form && (
        <>
          <p className={p.muted}>Para un dato que el archivo o el PDF trajo mal. El cambio queda en el historial con su motivo.</p>
          <Field label="Tercero" required>
            {() => (
              <Combobox
                options={opciones.terceros.map((t) => ({ value: t.id, label: `${t.razonSocial}${t.nit ? ` · NIT ${nit(t.nit)}` : ''}` }))}
                value={form.terceroId ?? ''}
                onChange={(v) => setForm((f) => ({ ...f, terceroId: Number(v) || null }))}
                placeholder="Buscar por razón social o NIT…"
                emptyMessage="Sin terceros que coincidan."
              />
            )}
          </Field>
          <div className={p.formRow}>
            <Field label="Puntaje (0 a 500)">{(a) => <TextInput {...a} type="number" min={0} max={500} step="0.1" placeholder="Ej.: 412,5" value={form.puntaje} onChange={(e) => setForm((f) => ({ ...f, puntaje: e.target.value }))} />}</Field>
            <Field label="Fecha" helper={`Debe quedar en ${anio} (el año del consecutivo).`}>
              {(a) => <TextInput {...a} type="date" min={`${anio}-01-01`} max={`${anio}-12-31` < hoyISO() ? `${anio}-12-31` : hoyISO()} value={form.fecha} onChange={(e) => setForm((f) => ({ ...f, fecha: e.target.value }))} />}
            </Field>
          </div>
          <Field label="Motivo" required>{(a) => <Textarea {...a} rows={2} maxLength={500} placeholder="Ej.: el PDF traía 41,25 y el puntaje real es 412,5" value={form.motivo} onChange={(e) => setForm((f) => ({ ...f, motivo: e.target.value }))} />}</Field>
          {error && <div className={p.error}>{error}</div>}
        </>
      )}
    </Modal>
  );
}
