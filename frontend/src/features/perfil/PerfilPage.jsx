// Mi perfil (rediseno 2026-10-09). Antes era una tarjeta con 4 datos; ahora responde a lo que la persona necesita saber
// de su propia cuenta: quien es, A QUE tiene acceso, en que frentes esta asignada y como protege su cuenta (vincular
// Microsoft). El resultado de vincular llega como ?ms_linked=... / ?ms_error=... (ver
// backend/src/modules/auth/auth.azure.js#callback).
// Rediseno 2026-12-02 (mockup "Mi perfil"): cabecera blanca, accesos por modulo a la izquierda; frentes y Microsoft a la derecha.
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext.jsx';
import { desvincularMicrosoft, iniciarVinculacionMicrosoft } from '../../api/auth.js';
import { listFrentes } from '../../api/frentes.js';
import { usuarioTienePermiso, ROL_LABELS } from '../../utils/permisos.js';
import { NAV_GROUPS } from '../../utils/navModulos.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { CabeceraFicha, Pildora, Tarjeta, textoPeligro } from '../../components/ui/Ficha.jsx';
import { iniciales } from '../configuracion/usuarioUtils.js';
import { useAvisos } from '../../components/estados/index.js';
import pg from '../../components/ui/Pagina.module.css';
import p from './PerfilPage.module.css';

export function PerfilPage() {
  const { usuario, refrescarPerfil, modo } = useAuth();
  // Con el portal obligatorio el login es el del portal: la vinculacion de Microsoft de esta app ya no aplica (sus rutas responden 410).
  const conMicrosoftPropio = modo !== 'required';
  const [searchParams] = useSearchParams();
  const msLinked = searchParams.get('ms_linked');
  const msError = searchParams.get('ms_error');
  const avisos = useAvisos();
  useEffect(() => {
    if (msLinked) avisos.exito(`Cuenta de Microsoft vinculada: ${msLinked}`);
  }, [msLinked, avisos]);

  const [frentes, setFrentes] = useState(null);
  const [errorMs, setErrorMs] = useState(null);

  useEffect(() => {
    if (!usuario) return;
    listFrentes()
      .then((res) => setFrentes(res.data.filter((f) => f.usuarioIds?.includes(usuario.id))))
      .catch(() => setFrentes([]));
  }, [usuario?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // A que pantallas entra esta persona, agrupadas por modulo -- sale del mismo arbol del menu lateral, filtrado
  // por sus permisos reales (no se pide la lista de roles, que solo ve un admin).
  const accesos = useMemo(() => {
    if (!usuario) return [];
    return NAV_GROUPS.map((g) => ({
      titulo: g.title,
      items: g.items.filter((i) => (i.soloAdmin ? usuario.esAdmin : !i.permiso || usuario.esAdmin || usuarioTienePermiso(usuario, i.permiso))).map((i) => i.label),
    })).filter((g) => g.items.length > 0).concat(usuario.esAdmin ? [{ titulo: 'Configuración (administrador)', items: ['Usuarios', 'Roles', 'Workflows', 'Proyectos', 'Frentes'] }] : []);
  }, [usuario]);

  if (!usuario) return null;

  async function handleDesvincular() {
    setErrorMs(null);
    try {
      await desvincularMicrosoft();
      await refrescarPerfil();
    } catch (err) {
      setErrorMs(err.message);
    }
  }

  const rolPrincipal = usuario.esAdmin ? 'Administrador' : (usuario.roles ?? []).map((r) => ROL_LABELS[r] ?? r)[0];

  return (
    <div className={pg.page}>
      <div className={pg.headerText}>
        <h1 className={pg.title}>Mi perfil</h1>
        <p className={pg.subtitle}>Tu cuenta en Contratación: a qué tienes acceso y en qué frentes participas.</p>
      </div>

      <CabeceraFicha
        nivel="h2"
        iniciales={iniciales(usuario.nombre)}
        titulo={usuario.nombre}
        pildora={rolPrincipal ? <Pildora tono="info">{rolPrincipal}</Pildora> : null}
        meta={[usuario.email, usuario.cargo, (usuario.roles ?? []).length > 1 ? (usuario.roles ?? []).map((r) => ROL_LABELS[r] ?? r).join(' · ') : null].filter(Boolean).join(' · ')}
      />

      {msError && (
        <p className={pg.error} role="alert">
          {msError}
        </p>
      )}

      <div className={pg.dosColumnas}>
        <Tarjeta titulo="A qué tienes acceso" ayuda="Según tus roles. Si necesitas algo más, pídeselo a un administrador.">
          {accesos.length === 0 ? (
            <p className={p.vacio}>Tus roles no dan acceso a pantallas del menú.</p>
          ) : (
            <div className={p.accesos}>
              {accesos.map((g) => (
                <div key={g.titulo} className={p.accesoGrupo}>
                  <p className={p.accesoTitulo}>{g.titulo}</p>
                  <div className={p.chips}>
                    {g.items.map((i) => (
                      <Pildora key={i} tono="info">
                        {i}
                      </Pildora>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Tarjeta>

        <aside className={pg.lateral}>
          <Tarjeta titulo="Mis frentes" ayuda="De aquí salen las solicitudes que ves y que puedes crear.">
            {frentes === null ? (
              <p className={p.vacio}>Cargando…</p>
            ) : frentes.length === 0 ? (
              <p className={p.vacio}>No estás asignado a ningún frente.</p>
            ) : (
              <dl className={pg.datosLista}>
                {frentes.map((f) => (
                  <div key={f.id}>
                    <dt>
                      <strong className={p.frente}>{f.nombre}</strong>
                    </dt>
                    <dd>{f.proyecto?.nombre ?? ''}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Tarjeta>

          {conMicrosoftPropio && (
            <Tarjeta titulo="Cuenta de Microsoft">
              <div className={p.microsoft}>
                <svg width="18" height="18" viewBox="0 0 21 21" aria-hidden="true" className={p.microsoftLogo}>
                  <rect x="1" y="1" width="9" height="9" fill="#f25022" />
                  <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
                  <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
                  <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
                </svg>
                <span className={p.microsoftTexto}>
                  <strong>{usuario.microsoft_email ? 'Vinculada' : 'Sin vincular'}</strong>
                  <span>{usuario.microsoft_email ?? 'Se vincula sola la primera vez que entras con "Continuar con Microsoft".'}</span>
                </span>
                {usuario.microsoft_email ? (
                  <button type="button" className={textoPeligro} onClick={handleDesvincular}>
                    Desvincular
                  </button>
                ) : (
                  <Button type="button" variant="secondary" onClick={iniciarVinculacionMicrosoft}>
                    Vincular
                  </Button>
                )}
              </div>
              {errorMs && (
                <p className={pg.error} role="alert">
                  {errorMs}
                </p>
              )}
            </Tarjeta>
          )}
        </aside>
      </div>
    </div>
  );
}
