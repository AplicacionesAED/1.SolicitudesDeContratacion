// Parametros del sistema: cortes del semaforo, alerta critica, vigencia de la evaluacion inicial y datos del documento.
import { useEffect, useState } from 'react';
import { parametrosApi } from '../../../api/evaluaciones.js';
import { Button } from '../../../components/ui/Button.jsx';
import { Field, TextInput } from '../../../components/ui/Field.jsx';
import { BANDAS_LISTA, mensajeError } from '../comunes/formato.js';
import p from '../../../components/ui/Pagina.module.css';

export default function ParametrosPage() {
  const [prm, setPrm] = useState(null);
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    parametrosApi.ver().then((r) => setPrm(r.data)).catch((e) => setError(e.message));
  }, []);

  if (!prm) return <>{error ? <div className={p.error}>{error}</div> : <p className={p.loading}>Cargando…</p>}</>;
  const set = (grupo, campo) => (e) => setPrm((x) => ({ ...x, [grupo]: { ...x[grupo], [campo]: e.target.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value } }));

  async function guardar() {
    setError(null);
    setAviso(null);
    setGuardando(true);
    try {
      const r = await parametrosApi.guardar(prm);
      setPrm(r.data);
      setAviso('Parámetros guardados. Aplican desde ya al cuadro, el tablero y las alertas.');
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardando(false);
    }
  }

  const { muyConfiable, confiable, aceptable } = prm.bandas;
  const rangos = [`≥ ${muyConfiable}`, `${confiable} – ${muyConfiable - 0.1}`, `${aceptable} – ${confiable - 0.1}`, `< ${aceptable}`];

  return (
    <>
      <div className={p.header}>
        <div className={p.headerText}>
          <h1 className={p.title}>Parámetros</h1>
          <p className={p.subtitle}>Reglas que usan el semáforo, las alertas y el documento de cada evaluación.</p>
        </div>
      </div>
      {aviso && <div className={p.success}>{aviso}</div>}
      {error && <div className={p.error}>{error}</div>}
      <section className={p.card}>
        <h2 className={p.cardTitle}>Semáforo (escala de 500)</h2>
        <div className={p.formRow}>
          <Field label="Muy confiable desde">{(a) => <TextInput {...a} type="number" min={1} max={500} value={muyConfiable} onChange={set('bandas', 'muyConfiable')} />}</Field>
          <Field label="Confiable desde">{(a) => <TextInput {...a} type="number" min={1} max={500} value={confiable} onChange={set('bandas', 'confiable')} />}</Field>
          <Field label="Aceptable con acciones desde">{(a) => <TextInput {...a} type="number" min={1} max={500} value={aceptable} onChange={set('bandas', 'aceptable')} />}</Field>
        </div>
        <ul className={p.chips}>
          {BANDAS_LISTA.map((b, i) => (
            <li key={b.clave} className={p.chip} style={{ borderColor: b.color }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: b.color }} aria-hidden="true" />
              {b.nombre}: {rangos[i]}
            </li>
          ))}
        </ul>
      </section>
      <section className={p.card}>
        <h2 className={p.cardTitle}>Alerta de desempeño crítico</h2>
        <div className={p.formRow}>
          <Field label="Puntaje por debajo de" helper="Distinto del corte del semáforo a propósito (así venía del proceso).">{(a) => <TextInput {...a} type="number" min={1} max={500} value={prm.alertaCritica.umbral} onChange={set('alertaCritica', 'umbral')} />}</Field>
          <Field label="Evaluaciones seguidas">{(a) => <TextInput {...a} type="number" min={1} max={10} value={prm.alertaCritica.consecutivas} onChange={set('alertaCritica', 'consecutivas')} />}</Field>
        </div>
      </section>
      <section className={p.card}>
        <h2 className={p.cardTitle}>Vigencia de la evaluación inicial</h2>
        <div className={p.formRow}>
          <Field label="Días de vigencia">{(a) => <TextInput {...a} type="number" min={1} value={prm.vigenciaEi.dias} onChange={set('vigenciaEi', 'dias')} />}</Field>
          <Field label="Avisar desde (días antes)">{(a) => <TextInput {...a} type="number" min={0} value={prm.vigenciaEi.avisoDias} onChange={set('vigenciaEi', 'avisoDias')} />}</Field>
          <Field label="Tendencia: cambio mínimo (puntos)" helper="Para marcar que un contratista sube o baja mes a mes.">{(a) => <TextInput {...a} type="number" min={0} value={prm.tendencia.umbral} onChange={set('tendencia', 'umbral')} />}</Field>
        </div>
      </section>
      <section className={p.card}>
        <h2 className={p.cardTitle}>Documento de la evaluación</h2>
        <div className={p.formRow}>
          <Field label="Empresa">{(a) => <TextInput {...a} value={prm.empresa.nombre} onChange={set('empresa', 'nombre')} maxLength={160} />}</Field>
          <Field label="Firma de visto bueno">{(a) => <TextInput {...a} value={prm.empresa.vistoBueno} onChange={set('empresa', 'vistoBueno')} maxLength={160} />}</Field>
        </div>
      </section>
      <div>
        <Button onClick={guardar} disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar parámetros'}
        </Button>
      </div>
    </>
  );
}
