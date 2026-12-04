// Formatos EI, ES y EF: criterios, normas, pesos, escalas y rubricas. Guardar crea una VERSION nueva y la deja vigente; las
// evaluaciones ya hechas siguen ligadas a la version con que se calificaron. Se puede volver a una version anterior.
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { formatosApi } from '../../../api/evaluaciones.js';
import { Button } from '../../../components/ui/Button.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Field, Select, Textarea, TextInput } from '../../../components/ui/Field.jsx';
import { TipoBadge } from '../comunes/dominio.jsx';
import { ESCALAS } from '../comunes/puntaje.js';
import { fechaHora, mensajeError, TIPOS } from '../comunes/formato.js';
import { Tabs } from '../../../components/ui/Tabs.jsx';
import { useAvisos, useConfirmar } from '../../../components/estados/index.js';
import p from '../../../components/ui/Pagina.module.css';
import s from './Configuracion.module.css';

const NOMBRES_ESCALA = { cero_cinco: '0 a 5 (0 = no cumple)', uno_cinco: '1 a 5 (rúbrica)', frecuencia: 'Frecuencia 1 a 4' };

export default function FormatosPage() {
  const [tipo, setTipo] = useState('EI');
  const [versiones, setVersiones] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const avisos = useAvisos();
  const confirmar = useConfirmar();
  const [guardando, setGuardando] = useState(false);

  async function cargar(t = tipo) {
    const r = await formatosApi.versiones(t);
    setVersiones(r.data);
    const vigente = r.data.find((v) => v.vigente) ?? r.data[0];
    setForm(vigente ? { nombre: vigente.nombre, codigo: vigente.codigo ?? '', puntajeMinimo: vigente.puntajeMinimo, notas: '', criterios: vigente.criterios.map((c) => ({ ...c, pesoPct: Math.round(c.peso * 10000) / 100 })) } : null);
  }

  useEffect(() => {
    setError(null);
    cargar(tipo).catch((e) => setError(e.message));
  }, [tipo]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!form) return <>{error ? <div className={p.error}>{error}</div> : <p className={p.loading}>Cargando…</p>}</>;

  const suma = Math.round(form.criterios.reduce((a, c) => a + (Number(c.pesoPct) || 0), 0) * 100) / 100;
  const setCriterio = (i, cambios) => setForm((f) => ({ ...f, criterios: f.criterios.map((c, j) => (j === i ? { ...c, ...cambios } : c)) }));
  const mover = (i, d) =>
    setForm((f) => {
      const lista = [...f.criterios];
      [lista[i], lista[i + d]] = [lista[i + d], lista[i]];
      return { ...f, criterios: lista };
    });

  async function guardar() {
    setError(null);
    if (Math.abs(suma - 100) > 0.05) return setError(`Los pesos deben sumar 100 % (hoy suman ${suma} %)`);
    setGuardando(true);
    try {
      const datos = {
        nombre: form.nombre,
        codigo: form.codigo || null,
        puntajeMinimo: Number(form.puntajeMinimo),
        notas: form.notas || null,
        criterios: form.criterios.map(({ pesoPct, ...c }) => ({ ...c, peso: Number(pesoPct) / 100, niveles: c.niveles?.length ? c.niveles : undefined })),
      };
      const r = await formatosApi.nuevaVersion(tipo, datos);
      avisos.exito(`Guardada la versión ${r.data.version}; queda vigente para las evaluaciones nuevas.`);
      await cargar();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardando(false);
    }
  }

  async function activar(v) {
    const ok = await confirmar({ titulo: `¿Volver a la versión ${v.version} del formato ${tipo}?`, texto: 'Las evaluaciones nuevas usarán sus criterios.', boton: 'Volver a esta versión', tono: 'normal' });
    if (!ok) return;
    try {
      await formatosApi.activar(v.id);
      await cargar();
      avisos.exito(`La versión ${v.version} quedó vigente.`);
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  return (
    <>
      <div className={p.header}>
        <div className={p.headerText}>
          <h1 className={p.title}>Formatos y criterios</h1>
          <p className={p.subtitle}>Al guardar se crea una versión nueva (las evaluaciones ya hechas conservan la suya). “No aplica” reparte el peso del criterio entre los demás.</p>
        </div>
      </div>
      <Tabs ariaLabel="Formato" tabs={['EI', 'ES', 'EF'].map((t) => ({ key: t, label: `${t} · ${TIPOS[t].nombre}` }))} value={tipo} onChange={setTipo} />

      <section className={p.card}>
        <div className={p.formRow}>
          <Field label="Nombre del formato" required>{(a) => <TextInput {...a} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} maxLength={120} />}</Field>
          <Field label="Código del SGC" helper="Ej. FT-CO-03 (el prototipo traía un código provisional)">{(a) => <TextInput {...a} value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} maxLength={40} />}</Field>
          <Field label="Puntaje mínimo requerido (de 500)">{(a) => <TextInput {...a} type="number" min={0} max={500} value={form.puntajeMinimo} onChange={(e) => setForm({ ...form, puntajeMinimo: e.target.value })} />}</Field>
        </div>
        <div className={s.criteriosCabeza}>
          <h2 className={p.cardTitle}>
            <TipoBadge tipo={tipo} /> Criterios
          </h2>
          <span className={Math.abs(suma - 100) > 0.05 ? s.sumaMal : s.sumaBien}>Suma de pesos: {suma} %</span>
        </div>
        <ol className={s.criterios}>
          {form.criterios.map((c, i) => (
            <li key={c.id ?? i} className={s.criterio}>
              <div className={s.criterioFila}>
                <span className={s.num}>{i + 1}</span>
                <Field label="Criterio" className={s.crece}>{(a) => <TextInput {...a} value={c.nombre} onChange={(e) => setCriterio(i, { nombre: e.target.value })} maxLength={200} />}</Field>
                <Field label="Norma">{(a) => <TextInput {...a} value={c.norma ?? ''} onChange={(e) => setCriterio(i, { norma: e.target.value })} maxLength={40} placeholder="ISO 9001" />}</Field>
                <Field label="Peso %">{(a) => <TextInput {...a} type="number" min={0} max={100} step="0.5" value={c.pesoPct} onChange={(e) => setCriterio(i, { pesoPct: e.target.value })} />}</Field>
                <Field label="Escala">
                  {(a) => (
                    <Select {...a} value={c.escala} onChange={(e) => setCriterio(i, { escala: e.target.value, niveles: undefined })}>
                      {Object.keys(ESCALAS).map((k) => (
                        <option key={k} value={k}>
                          {NOMBRES_ESCALA[k]}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <div className={s.botonesFila}>
                  <button type="button" className={s.icono} aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)}>
                    <ArrowUp size={16} />
                  </button>
                  <button type="button" className={s.icono} aria-label="Bajar" disabled={i === form.criterios.length - 1} onClick={() => mover(i, 1)}>
                    <ArrowDown size={16} />
                  </button>
                  <button type="button" className={s.icono} aria-label="Quitar criterio" disabled={form.criterios.length === 1} onClick={() => setForm((f) => ({ ...f, criterios: f.criterios.filter((_, j) => j !== i) }))}>
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
              <Field label="Descripción o pregunta">{(a) => <Textarea {...a} rows={2} value={c.descripcion ?? ''} onChange={(e) => setCriterio(i, { descripcion: e.target.value })} maxLength={1000} />}</Field>
              <details className={s.rubrica} open={Boolean(c.niveles?.length)}>
                <summary>Textos de cada nivel {c.niveles?.length ? '(rúbrica propia)' : '(los de la escala)'}</summary>
                <div className={s.niveles}>
                  {(c.niveles?.length ? c.niveles : ESCALAS[c.escala].niveles).map((n, k) => (
                    <Field key={n.valor} label={`Nivel ${n.valor}`}>
                      {(a) => (
                        <TextInput
                          {...a}
                          value={n.texto}
                          maxLength={300}
                          onChange={(e) => {
                            const base = c.niveles?.length ? c.niveles : ESCALAS[c.escala].niveles.map((x) => ({ ...x }));
                            setCriterio(i, { niveles: base.map((x, m) => (m === k ? { ...x, texto: e.target.value } : x)) });
                          }}
                        />
                      )}
                    </Field>
                  ))}
                </div>
                {c.niveles?.length > 0 && (
                  <Button variant="ghost" onClick={() => setCriterio(i, { niveles: undefined })}>
                    Usar los textos de la escala
                  </Button>
                )}
              </details>
            </li>
          ))}
        </ol>
        <div>
          <Button variant="secondary" onClick={() => setForm((f) => ({ ...f, criterios: [...f.criterios, { nombre: 'Nuevo criterio', norma: 'ISO 9001', descripcion: '', escala: tipo === 'EI' ? 'cero_cinco' : 'uno_cinco', pesoPct: 0 }] }))}>
            <Plus size={16} aria-hidden="true" /> Agregar criterio
          </Button>
        </div>
        <Field label="Notas de esta versión" helper="Qué cambió y por qué (queda en el historial de versiones).">
          {(a) => <TextInput {...a} value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} maxLength={500} />}
        </Field>
        {error && <div className={p.error}>{error}</div>}
        <div>
          <Button onClick={guardar} disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar como versión nueva'}
          </Button>
        </div>
      </section>

      <section className={p.card}>
        <h2 className={p.cardTitle}>Versiones del formato {tipo}</h2>
        <div className={p.tableWrap} data-lenis-prevent>
          <table className={p.table}>
            <thead>
              <tr>
                <th>Versión</th>
                <th>Código</th>
                <th>Criterios</th>
                <th>Notas</th>
                <th className={p.num}>Evaluaciones</th>
                <th>Creada</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {versiones.map((v) => (
                <tr key={v.id}>
                  <td>
                    v{v.version} {v.vigente && <Badge variant="success">Vigente</Badge>}
                  </td>
                  <td>{v.codigo ?? '—'}</td>
                  <td>{v.criterios.length}</td>
                  <td className={p.ellipsis}>{v.notas ?? '—'}</td>
                  <td className={p.num}>{v.evaluaciones}</td>
                  <td className={p.nowrap}>{fechaHora(v.creadoEn)}</td>
                  <td>
                    {!v.vigente && (
                      <Button variant="ghost" onClick={() => activar(v)}>
                        Volver a esta
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
