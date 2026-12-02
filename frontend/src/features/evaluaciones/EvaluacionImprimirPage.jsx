// Documento oficial de una evaluacion para imprimir o guardar como PDF (desde el navegador). Va fuera del armazon de la app.
import { useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { evaluacionesApi, parametrosApi } from '../../api/evaluaciones.js';
import { useCarga } from './comunes/hooks.js';
import { nivelesDe, NA } from './comunes/puntaje.js';
import { fecha, nit, puntaje, ESTADOS_OBRA, TIPOS } from './comunes/formato.js';
import s from './EvaluacionImprimir.module.css';

export default function EvaluacionImprimirPage() {
  const { id } = useParams();
  const { data, error } = useCarga(() => Promise.all([evaluacionesApi.detalle(id), parametrosApi.ver()]).then(([e, prm]) => ({ data: { e: e.data, empresa: prm.data.empresa } })), [id]);
  if (error) return <p className={s.mensaje}>{error.message}</p>;
  if (!data) return <p className={s.mensaje}>Cargando…</p>;
  const { e, empresa } = data;
  const criterios = e.formato?.criterios ?? [];
  const conRespuestas = Object.keys(e.respuestas ?? {}).length > 0;
  const fila = (etiqueta, valor) => (
    <div>
      <dt>{etiqueta}</dt>
      <dd>{valor || '—'}</dd>
    </div>
  );

  return (
    <div className={s.fondo}>
      <div className={s.barra}>
        <button type="button" onClick={() => window.print()} className={s.imprimir}>
          <Printer size={16} aria-hidden="true" /> Imprimir / Guardar como PDF
        </button>
      </div>
      <article className={s.hoja}>
        <header className={s.encabezado}>
          <img src={`${import.meta.env.BASE_URL}aed-logo.png`} alt="AED" className={s.logo} />
          <div>
            <p className={s.empresa}>{empresa?.nombre}</p>
            <h1>{e.formato?.nombre ?? TIPOS[e.tipo].nombre}</h1>
            <p className={s.meta}>
              {e.formato?.codigo ? `Código ${e.formato.codigo} · ` : ''}Versión {e.formato?.version ?? 1}
            </p>
          </div>
          <div className={s.consecutivo}>
            <span>Consecutivo</span>
            <strong>{e.consecutivo ?? 'BORRADOR'}</strong>
            <span>Fecha {fecha(e.fecha)}</span>
          </div>
        </header>
        {e.estado === 'ANULADA' && <p className={s.anulada}>ANULADA · {e.motivoAnulacion}</p>}

        <section>
          <h2>Datos generales</h2>
          <dl className={s.datos}>
            {fila('Razón social', e.contratista)}
            {fila('NIT', nit(e.nit))}
            {fila('Solicitud', e.solicitud?.consecutivo)}
            {fila('Frente', e.frente ? [e.frente.codigo, e.frente.nombre, e.frente.proyecto].filter(Boolean).join(' · ') : e.frenteTexto)}
            {fila('Etapa', e.etapa)}
            {fila('Código de obra', e.codigoObra)}
            {fila('Especialidad', e.especialidad ? `${e.especialidad.nombre}` : null)}
            {fila('Área solicitante', e.area?.nombre)}
            {fila('Representante', e.representante)}
            {e.tipo !== 'EI' && fila('Estado en obra', ESTADOS_OBRA[e.estadoObra])}
            {fila('Dirección', e.direccion)}
            {fila('Teléfono / correo', [e.celular, e.correo].filter(Boolean).join(' · '))}
          </dl>
        </section>

        <section>
          <h2>Criterios de evaluación</h2>
          {conRespuestas ? (
            <table className={s.tabla}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Criterio</th>
                  <th>Calificación asignada</th>
                  <th>Peso base</th>
                  <th>Peso ajustado</th>
                  <th>Puntos</th>
                </tr>
              </thead>
              <tbody>
                {criterios.map((c, i) => {
                  const r = e.respuestas?.[c.id];
                  const det = e.detallePuntaje?.find((d) => d.id === c.id);
                  const nivel = nivelesDe(c).find((n) => n.valor === r?.valor);
                  return (
                    <tr key={c.id}>
                      <td>{i + 1}</td>
                      <td>
                        <strong>{c.nombre}</strong> {c.norma && <span className={s.norma}>{c.norma}</span>}
                        {r?.aclaracion && <div className={s.aclaracion}>{r.aclaracion}</div>}
                      </td>
                      <td>{r?.valor === NA ? 'N/A — Omitida' : nivel ? `${nivel.valor} · ${nivel.texto}` : '—'}</td>
                      <td className={s.num}>{Math.round(c.peso * 1000) / 10}%</td>
                      <td className={s.num}>{det?.pesoAjustado ? `${Math.round(det.pesoAjustado * 1000) / 10}%` : '—'}</td>
                      <td className={s.num}>{r?.valor === NA ? '—' : puntaje(det?.puntos)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p>Evaluación importada: solo se registró el puntaje total.</p>
          )}
          <div className={s.total} style={{ '--banda': e.banda?.color ?? '#5b6673' }}>
            <span>Total</span>
            <strong>{puntaje(e.puntaje)} / 500</strong>
            <span className={s.banda}>{e.banda?.nombre ?? 'Sin dato'}</span>
            <span>Mínimo requerido: {e.formato?.puntajeMinimo ?? 251}</span>
          </div>
          {e.previa && (
            <p className={s.previa}>
              Histórico en el frente: {e.previa.consecutivo} del {fecha(e.previa.fecha)} con {puntaje(e.previa.puntaje)} pts ({e.puntaje - e.previa.puntaje >= 0 ? '+' : ''}
              {puntaje(e.puntaje - e.previa.puntaje)} pts).
            </p>
          )}
        </section>

        {(e.observaciones || e.fortalezas || e.oportunidades) && (
          <section>
            <h2>Observaciones</h2>
            {e.observaciones && <p className={s.parrafo}>{e.observaciones}</p>}
            {e.fortalezas && (
              <p className={s.parrafo}>
                <strong>Fortalezas: </strong>
                {e.fortalezas}
              </p>
            )}
            {e.oportunidades && (
              <p className={s.parrafo}>
                <strong>Oportunidades de mejora: </strong>
                {e.oportunidades}
              </p>
            )}
          </section>
        )}

        <footer className={s.firmas}>
          <div>
            <span className={s.linea} />
            <strong>{e.evaluadorNombre ?? 'Evaluador'}</strong>
            {e.evaluadorCedula && <span>C.C. {e.evaluadorCedula}</span>}
            <span>Evaluador · {fecha(e.fecha)}</span>
          </div>
          <div>
            <span className={s.linea} />
            <strong>{empresa?.vistoBueno}</strong>
          </div>
        </footer>
      </article>
    </div>
  );
}
