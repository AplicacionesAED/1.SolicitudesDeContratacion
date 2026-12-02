// Puerto de otrosiForm.tsx -- selecciona un contrato/orden COMPLETADA como
// padre, precarga el cronograma del "baseline" vigente (el otrosí completado
// más reciente, o el padre mismo si no tiene otrosís) para que el usuario lo
// ajuste, y bloquea la creación si ese baseline ya venció -- el backend
// (`solicitud.service.js#crearOtrosi`) vuelve a validar todo esto de verdad,
// acá es solo para no dejar clickear un padre inválido.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import { listSolicitudes, getSolicitud, createSolicitud, guardarCronograma } from '../../api/solicitudes.js';
import { numeroALetras, formatCurrency, categoriaSlug, soloDigitos, formatearMiles } from '../../utils/solicitudes.js';
import { CronogramaBuilder } from './CronogramaBuilder.jsx';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, TextInput } from '../../components/ui/Field.jsx';
import styles from './Solicitudes.module.css';
import f from './Formulario.module.css';
import v from './FormularioV2.module.css';

const CRONOGRAMA_VACIO = { tieneFases: false, fechaInicio: '', fechaFin: '', fases: [], actividades: [{ descripcion: '', fechaInicio: '', fechaFin: '' }] };

// Entre los otrosís COMPLETADOS de un mismo padre, cuál es la línea base
// vigente -- mismo criterio que solicitud.otrosi.js#pickMostRecentOtrosi
// (mayor numeroOtrosi gana, creadoEn solo desempata).
function elegirBaseline(detallePadre) {
  const completados = (detallePadre.otrosis ?? []).filter((o) => o.estado === 'COMPLETADA');
  if (completados.length === 0) return detallePadre;
  return [...completados].sort((a, b) => {
    const an = a.numeroOtrosi ?? -1;
    const bn = b.numeroOtrosi ?? -1;
    if (an !== bn) return bn - an;
    return new Date(b.creadoEn).getTime() - new Date(a.creadoEn).getTime();
  })[0];
}

export function OtrosiForm({ tipo, categoria }) {
  const navigate = useNavigate();
  const [solicitudes, setSolicitudes] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [padre, setPadre] = useState(null);
  // Rediseno 2026-12-02 (mockup "Otrosí por tiempo"): elegir el contrato ya no salta solo al paso 2; se confirma con "Siguiente".
  const [paso, setPaso] = useState(1);
  const [elegidoId, setElegidoId] = useState(null);
  const [vigenteHasta, setVigenteHasta] = useState(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [nuevoValor, setNuevoValor] = useState('');
  const [cronograma, setCronograma] = useState(CRONOGRAMA_VACIO);
  const [cronogramaError, setCronogramaError] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    listSolicitudes({ estado: 'COMPLETADA', categoria }).then((res) => setSolicitudes(res.data));
  }, [categoria]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return solicitudes.filter((s) => {
      if (s.tipo === 'ORDEN_SERVICIO') return false;
      if (!q) return true;
      return s.consecutivo.toLowerCase().includes(q) || (s.tercero?.razonSocial ?? '').toLowerCase().includes(q) || (s.descripcionActividad ?? '').toLowerCase().includes(q);
    });
  }, [solicitudes, busqueda]);

  async function seleccionarPadre(row) {
    setCargandoDetalle(true);
    setError(null);
    setElegidoId(row.id);
    setPadre(null);
    setVigenteHasta(null);
    try {
      const res = await getSolicitud(row.id);
      const detalle = res.data;
      // ANULADA cuenta como "ya no está activo" -- mismo criterio que
      // solicitud.service.js#crearOtrosi (backend), un otrosí anulado no
      // debe bloquear crear uno nuevo sobre el mismo contrato.
      const activo = (detalle.otrosis ?? []).find((o) => !['COMPLETADA', 'ANULADA'].includes(o.estado));
      if (activo) {
        setError(`Este contrato ya tiene un otrosí activo (${activo.consecutivo}). Debe completarse antes de crear uno nuevo.`);
        return;
      }

      const baseline = elegirBaseline(detalle);
      const fechaFinBaseline = baseline.cronograma?.fechaFin;
      if (fechaFinBaseline) {
        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        const fechaFin = new Date(fechaFinBaseline);
        fechaFin.setHours(0, 0, 0, 0);
        if (hoy >= fechaFin) {
          setError(`No se puede crear el otrosí. El contrato venció el ${fechaFin.toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' })}.`);
          return;
        }
      }

      setPadre(detalle);
      setVigenteHasta(fechaFinBaseline ?? null);
      setCronograma(
        baseline.cronograma
          ? { tieneFases: baseline.cronograma.tieneFases, fechaInicio: baseline.cronograma.fechaInicio, fechaFin: baseline.cronograma.fechaFin, fases: baseline.cronograma.fases, actividades: baseline.cronograma.actividades.length > 0 ? baseline.cronograma.actividades : CRONOGRAMA_VACIO.actividades }
          : CRONOGRAMA_VACIO
      );
      // El valor llega como DECIMAL ("221000000.00"): se redondea a pesos, si no soloDigitos() pegaria los centavos y lo multiplicaria por 100.
      if (tipo === 'OTROSI_TIEMPO_CANTIDAD') {
        const base = baseline.valorFinal ?? detalle.valorFinal;
        setNuevoValor(base != null && base !== '' ? String(Math.round(Number(base))) : '');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setCargandoDetalle(false);
    }
  }

  function validarCronograma() {
    if (!cronograma.actividades.some((a) => a.descripcion.trim().length > 0)) {
      setCronogramaError('Debes registrar al menos una actividad en el cronograma.');
      return false;
    }
    setCronogramaError('');
    return true;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!padre) return;
    if (!validarCronograma()) return;
    setError(null);
    setEnviando(true);
    try {
      const payload = { tipo, categoria: padre.categoria, solicitudPadreId: padre.id };
      if (tipo === 'OTROSI_TIEMPO_CANTIDAD' && nuevoValor) {
        payload.valorFinal = Number(nuevoValor);
        payload.valorEnLetras = numeroALetras(Number(nuevoValor));
      }
      const res = await createSolicitud(payload);
      if (cronograma.fechaInicio && cronograma.fechaFin) {
        await guardarCronograma(res.data.id, cronograma);
      }
      navigate(`/solicitudes/${res.data.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  }

  const fechaLarga = (iso) => new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
  const titulo = tipo === 'OTROSI_TIEMPO_CANTIDAD' ? 'Otrosí por tiempo y cantidad' : 'Otrosí por tiempo';
  const pasos = ['Contrato a modificar', tipo === 'OTROSI_TIEMPO_CANTIDAD' ? 'Nuevo valor, fechas y envío' : 'Nuevas fechas y envío'];

  return (
    <form className={v.pagina} onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
      <BackLink to={`/solicitudes-${categoriaSlug(categoria)}/nueva`}>Nueva solicitud</BackLink>
      <h1 className={styles.title}>{titulo} · {categoria === 'DIRECTA' ? 'Directa' : 'Indirecta'}</h1>
      <p className={v.subtitulo}>{tipo === 'OTROSI_TIEMPO_CANTIDAD' ? 'Cambia el plazo, el valor o el alcance de un contrato completado.' : 'Amplía el plazo de un contrato completado.'} Dos pasos.</p>

      <ol className={f.stepper} aria-label="Pasos">
        {pasos.map((label, i) => {
          const n = i + 1;
          const hecho = n < paso;
          return (
            <li key={label} className={`${f.stepperItem} ${hecho ? f.stepperDone : ''} ${n === paso ? f.stepperCurrent : ''}`} aria-current={n === paso ? 'step' : undefined}>
              <button type="button" className={f.stepperBtn} onClick={() => (n === 1 || padre) && setPaso(n)} disabled={n === 2 && !padre}>
                <span className={f.stepperDot}>{hecho ? '✓' : n}</span>
                <span className={f.stepperLabel}>{label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {error && <p className={styles.errorBanner}>{error}</p>}

      <div className={v.cuerpo}>
        {paso === 1 ? (
          <section className={v.otrosiCard}>
            <div>
              <h2 className={v.otrosiTitulo}>¿Qué contrato vas a modificar?</h2>
              <p className={v.otrosiAyuda}>Solo aparecen contratos completados. Las órdenes de servicio no admiten otrosí.</p>
            </div>
            <label className={v.otrosiBuscador}>
              <Search size={16} aria-hidden="true" />
              <input type="search" placeholder="Consecutivo, contratista u objeto" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} aria-label="Buscar contrato" />
            </label>
            <div className={v.otrosiLista} role="radiogroup" aria-label="Contratos completados">
              {filtrados.map((s) => (
                <label key={s.id} className={`${v.otrosiContrato} ${elegidoId === s.id ? v.otrosiContratoActivo : ''}`} style={{ cursor: cargandoDetalle ? 'wait' : 'pointer' }}>
                  <input type="radio" name="contrato" className={v.otrosiRadio} checked={elegidoId === s.id} disabled={cargandoDetalle} onChange={() => seleccionarPadre(s)} />
                  <span className={v.otrosiTexto}>
                    <strong>{s.consecutivo}</strong>
                    <span>{[s.descripcionActividad, s.tercero?.razonSocial].filter(Boolean).join(' · ') || '—'}</span>
                  </span>
                  <strong className={v.otrosiValor}>{s.valorFinal ? formatCurrency(s.valorFinal) : '—'}</strong>
                </label>
              ))}
              {filtrados.length === 0 && <p className={v.otrosiAyuda}>Sin contratos completados que coincidan.</p>}
            </div>
          </section>
        ) : (
          <section className={v.otrosiCard}>
            <h2 className={v.otrosiTitulo}>{pasos[1]}</h2>
            <div className={styles.infoGrid}>
              <div className={styles.infoItem}><span className={styles.infoLabel}>Contrato base</span><span className={styles.infoValue} style={{ fontFamily: 'monospace' }}>{padre.consecutivo}</span></div>
              <div className={styles.infoItem}><span className={styles.infoLabel}>Contratista</span><span className={styles.infoValue}>{padre.tercero?.razonSocial}</span></div>
              {padre.valorFinal ? <div className={styles.infoItem}><span className={styles.infoLabel}>Valor actual</span><span className={styles.infoValue}>{formatCurrency(padre.valorFinal)}</span></div> : null}
            </div>
            {tipo === 'OTROSI_TIEMPO_CANTIDAD' && (
              <Field label="Nuevo valor final (COP)" helper="Déjalo igual si el otrosí solo modifica tiempo, no valor">
                {(p) => <TextInput {...p} inputMode="numeric" value={formatearMiles(nuevoValor)} onChange={(e) => setNuevoValor(soloDigitos(e.target.value))} placeholder="Ej: 15.000.000" />}
              </Field>
            )}
            <div>
              <p style={{ fontSize: 'var(--text-body-size)', fontWeight: 600, margin: '0 0 8px' }}>Cronograma {tipo === 'OTROSI_TIEMPO' ? '(ajusta la nueva fecha de fin)' : ''}</p>
              <CronogramaBuilder value={cronograma} onChange={(data) => { setCronograma(data); setCronogramaError(''); }} minDays={2} />
              {cronogramaError && <p style={{ color: 'var(--color-danger-ink)', fontSize: 'var(--text-data-size)', marginTop: 8 }}>{cronogramaError}</p>}
            </div>
          </section>
        )}

        <aside className={v.estePaso} aria-label="El contrato elegido">
          <h2>{paso === 1 ? 'El contrato elegido' : 'Este paso'}</h2>
          <ul>
            {(paso === 1
              ? [['Completado', Boolean(padre)], ['Sin otrosí activo', Boolean(padre)], [vigenteHasta ? `Vigente hasta el ${fechaLarga(vigenteHasta)}` : 'Todavía no vence', Boolean(padre)]]
              : [...(tipo === 'OTROSI_TIEMPO_CANTIDAD' ? [['Nuevo valor final', Boolean(nuevoValor)]] : []), ['Fechas de inicio y fin', Boolean(cronograma.fechaInicio && cronograma.fechaFin)], ['Al menos una actividad', cronograma.actividades.some((a) => a.descripcion.trim())]]
            ).map(([label, ok]) => (
              <li key={label} className={ok ? v.estePasoOk : undefined}>
                <span className={v.estePasoMarca}>{ok ? '✓' : '•'}</span>
                <span>{label}</span>
              </li>
            ))}
          </ul>
          <p className={v.estePasoNota}>
            {paso === 1
              ? 'En el siguiente paso pones la nueva fecha de fin; el cronograma se copia del contrato y solo ajustas las actividades.'
              : 'El cronograma viene del contrato: ajusta la fecha de fin y las actividades que cambian.'}
          </p>
        </aside>
      </div>

      <div className={`${f.pie} ${v.otrosiPie}`}>
        {paso === 1 ? (
          <Button type="button" variant="secondary" onClick={() => navigate(`/solicitudes-${categoriaSlug(categoria)}/nueva`)}>
            <ArrowLeft size={16} aria-hidden="true" /> Nueva solicitud
          </Button>
        ) : (
          <Button type="button" variant="secondary" onClick={() => setPaso(1)} disabled={enviando}>
            <ArrowLeft size={16} aria-hidden="true" /> Anterior
          </Button>
        )}
        <span style={{ flex: 1 }} />
        {paso === 1 ? (
          // key distinta: si React reusa el mismo <button> y le cambia el type a submit en pleno click, el formulario se envia solo.
          <Button key="siguiente" type="button" onClick={() => setPaso(2)} disabled={!padre || cargandoDetalle}>
            Siguiente: {tipo === 'OTROSI_TIEMPO_CANTIDAD' ? 'Nuevo valor y fechas' : 'Nuevas fechas'} <ArrowRight size={16} aria-hidden="true" />
          </Button>
        ) : (
          <Button key="crear" type="submit" disabled={enviando}>{enviando ? 'Creando…' : 'Crear otrosí'}</Button>
        )}
      </div>
    </form>
  );
}
