// Lista de workflows con el diseno del HRMS y Cartera (migracion de diseno 2026-10-09): una fila por categoria
// (Directas / Indirectas), cada una con su propio diagrama (WorkflowDiagramaPage.jsx) y su cuenta de desvios
// condicionales activos. El motor de aprobacion es UNO solo compartido; lo que cambia por categoria son los desvios.
// Rediseno 2026-12-02 (mockup "Configuración"): una sola tarjeta con titulo y ayuda, y la tabla con el recorrido de cada categoria y
// "Ver diagrama". Los desvios se editan dentro del diagrama.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { listDesvios } from '../../api/workflows.js';
import p from '../../components/ui/Pagina.module.css';
import r from '../../components/ui/Registro.module.css';
import a from './AccesosLayout.module.css';

// El recorrido normal de cada categoria (fijo en solicitud.estado.js; solo los desvios son configurables).
const CATEGORIAS = [
  {
    categoria: 'DIRECTA',
    slug: 'directas',
    nombre: 'Directas',
    pasos: '8 pasos',
    recorrido: 'Director de Obra → Residente Adm. → Controles → Contratos → Compras → Adpro → Aprobación final',
    nota: 'Sin Director Técnico',
  },
  {
    categoria: 'INDIRECTA',
    slug: 'indirectas',
    nombre: 'Indirectas',
    pasos: '7 u 8 pasos',
    recorrido: 'Director Técnico* → Director de Proyecto → Contratos → Minuta → Controles → Aprobación final',
    nota: '*solo si pide alguien de Técnica',
  },
];

export function WorkflowsPage() {
  const navigate = useNavigate();
  const [desvios, setDesvios] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    listDesvios()
      .then((res) => setDesvios(res.data))
      .catch((err) => setError(err.message));
  }, []);

  // Un desvio con condicion_categoria=null aplica a las dos categorias: cuenta para ambas filas.
  const aplicables = (categoria) => (desvios ?? []).filter((d) => !d.condicion_categoria || d.condicion_categoria === categoria);
  const activos = (categoria) => aplicables(categoria).filter((d) => d.activo).length;

  return (
    <section className={p.lista} aria-label="Flujos de aprobación">
      <div className={p.listaCabeza}>
        <div className={`${p.headerText} ${a.cabeceraTexto}`}>
          <h2 className={a.seccionTitulo}>Flujos de aprobación</h2>
          <span className={a.seccionAyuda}>El recorrido de cada categoría. Un desvío salta o agrega un paso según el rol de quien pide; se activan y editan desde el diagrama.</span>
        </div>
      </div>

      {error && (
        <p className={`${p.error} ${a.avisoEnTarjeta}`} role="alert">
          {error}
        </p>
      )}

      <div className={p.tableWrap} data-lenis-prevent>
        <table className={p.table}>
          <thead>
            <tr>
              <th>Categoría</th>
              <th>Recorrido</th>
              <th>Desvíos</th>
              <th>
                <span className={a.soloLector}>Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {CATEGORIAS.map(({ categoria, slug, nombre, pasos, recorrido, nota }) => {
              const total = aplicables(categoria).length;
              const act = activos(categoria);
              const ruta = `/configuracion/workflows/${slug}`;
              return (
                <tr key={slug} className={p.rowLink} onClick={() => navigate(ruta)}>
                  <td className={p.nowrap}>
                    <span className={p.dosLineas}>
                      <span className={p.strong}>{nombre}</span>
                      <span>{pasos}</span>
                    </span>
                  </td>
                  <td>
                    <span className={p.dosLineas}>
                      <span>{recorrido}</span>
                      <span>{nota}</span>
                    </span>
                  </td>
                  <td className={p.nowrap}>
                    {desvios === null ? <span className={r.secundario}>—</span> : total === 0 ? <span className={r.secundario}>Ninguno</span> : `${act === 1 ? '1 activo' : `${act} activos`} de ${total}`}
                  </td>
                  <td className={p.num}>
                    <Link to={ruta} className={a.enlaceFila} onClick={(e) => e.stopPropagation()}>
                      Ver diagrama
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
