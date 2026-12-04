// Ficha de usuario con el mismo diseno que la del HRMS y Cartera (migracion de diseno 2026-10-09):
// banner de detalle al editar, secciones en tarjetas (Cuenta / Roles y acceso / Microsoft / Contrasena) y
// barra de acciones. El id especial 'nueva' activa modo creacion en el mismo componente.
// Rediseno 2026-12-02 (mockup "Ficha de usuario"): cabecera blanca, tarjetas, roles y funcionalidades en chips, interruptor de
// cuenta activa y barra fija con Eliminar definitivamente / Cancelar / Guardar.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, TextInput } from '../../components/ui/Field.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { BarraAcciones, CabeceraFicha, ChipsSeleccion, Pildora, Tarjeta, campoFicha, gridCampos, textoPeligro } from '../../components/ui/Ficha.jsx';
import { createUsuario, getUsuario, removeUsuarioDefinitivo, updateUsuario } from '../../api/usuarios.js';
import { listRoles, listFuncionalidadesDisponibles } from '../../api/roles.js';
import { ROL_LABELS } from '../../utils/permisos.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { iniciales, fmtFecha, fmtAcceso } from './usuarioUtils.js';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado, useAvisos, useConfirmar } from '../../components/estados/index.js';
import p from '../../components/ui/Pagina.module.css';
import a from './AccesosLayout.module.css';

const VACIO = { nombre: '', email: '', roles: [], funcionalidades_adicionales: [], cargo: '', telefono: '', activo: true };

export function UsuarioFormPage() {
  const { id } = useParams();
  const esNuevo = id === 'nueva';
  const navigate = useNavigate();
  const { usuario: usuarioActual } = useAuth();

  const [form, setForm] = useState(VACIO);
  const [usuarioEditado, setUsuarioEditado] = useState(null);
  // Roles y funcionalidades REALES (tablas en vivo): un rol creado desde Roles queda asignable de inmediato.
  const [roles, setRoles] = useState([]);
  const [funcionalidades, setFuncionalidades] = useState({});
  const [loading, setLoading] = useState(!esNuevo);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  // Fallo al cargar el usuario que se edita: 404 = no existe; cualquier otro = error con Reintentar.
  const [errorCarga, setErrorCarga] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [requisitosFaltantes, setRequisitosFaltantes] = useState(null);
  const avisos = useAvisos();
  const confirmar = useConfirmar();
  const [eliminando, setEliminando] = useState(false);

  useEffect(() => {
    listRoles().then((res) => setRoles(res.data)).catch(() => {});
    listFuncionalidadesDisponibles().then((res) => setFuncionalidades(res.data)).catch(() => {});
    if (esNuevo) return;
    cargarUsuario();
  }, [id, esNuevo]); // eslint-disable-line react-hooks/exhaustive-deps

  function cargarUsuario() {
    setLoading(true);
    setErrorCarga(null);
    getUsuario(id)
      .then((res) => {
        setUsuarioEditado(res.data);
        setForm({ ...VACIO, ...res.data, cargo: res.data.cargo ?? '', telefono: res.data.telefono ?? '' });
      })
      .catch((err) => setErrorCarga(err))
      .finally(() => setLoading(false));
  }

  function setField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const opcionesRoles = useMemo(() => roles.map((rol) => ({ value: rol.nombre, label: ROL_LABELS[rol.nombre] ?? rol.nombre })), [roles]);
  const opcionesFuncionalidades = useMemo(() => Object.entries(funcionalidades).map(([slug, info]) => ({ value: slug, label: info.nombre })), [funcionalidades]);
  const permisosPorRol = useMemo(() => Object.fromEntries(roles.map((rol) => [rol.nombre, rol.permisos ?? []])), [roles]);

  const esAdminRol = roles.some((rol) => rol.es_admin && form.roles.includes(rol.nombre));
  // Lo que PODRA hacer: permisos de los roles elegidos + las funcionalidades concedidas a mano.
  const permisosEfectivos = useMemo(
    () => [...new Set([...form.roles.flatMap((rol) => permisosPorRol[rol] ?? []), ...form.funcionalidades_adicionales])],
    [form.roles, form.funcionalidades_adicionales, permisosPorRol]
  );
  const esMismaCuenta = Number(usuarioActual?.id) === Number(usuarioEditado?.id);

  async function handleEliminarDefinitivo() {
    const ok = await confirmar({
      titulo: `¿Eliminar la cuenta de ${usuarioEditado?.nombre}?`,
      texto: 'Se elimina de forma definitiva y no se puede deshacer. Si ya tiene solicitudes o registros asociados no se podrá borrar y deberá quedar inactiva.',
      boton: 'Eliminar',
    });
    if (!ok) return;
    setEliminando(true);
    try {
      await removeUsuarioDefinitivo(id);
      avisos.exito('Usuario eliminado');
      navigate('/configuracion/usuarios');
    } catch (err) {
      setError(err.message);
      setEliminando(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setRequisitosFaltantes(null);
    if (form.roles.length === 0) {
      setError('Selecciona al menos un rol');
      return;
    }
    setGuardando(true);
    try {
      const payload = {
        nombre: form.nombre,
        roles: form.roles,
        funcionalidades_adicionales: form.funcionalidades_adicionales,
        cargo: form.cargo || null,
        telefono: form.telefono || null,
      };
      if (esNuevo) await createUsuario({ ...payload, email: form.email });
      else await updateUsuario(id, { ...payload, activo: form.activo });
      avisos.exito(esNuevo ? 'Usuario creado' : 'Usuario guardado');
      navigate('/configuracion/usuarios');
    } catch (err) {
      setError(err.details?.formErrors?.join(', ') ?? err.message);
      setFieldErrors(err.details?.fieldErrors ?? {});
      setRequisitosFaltantes(err.details?.requisitos_faltantes ?? null);
      setGuardando(false);
    }
  }

  if (loading) return <CargaDetalle />;
  if (errorCarga) {
    if (errorCarga.status === 404 || errorCarga.status === 400) {
      return <RegistroNoEncontrado titulo="Este usuario no existe o fue eliminado" texto="Revisa el enlace o búscalo en la lista." volverA="/configuracion/usuarios" textoVolver="Volver a usuarios" />;
    }
    return (
      <div className={p.page}>
        <BackLink to="/configuracion/usuarios">Usuarios</BackLink>
        <ErrorCarga titulo="No se pudo cargar el usuario." mensaje={errorCarga.message} onReintentar={cargarUsuario} />
      </div>
    );
  }

  const puedeEliminar = !esNuevo && usuarioEditado && !usuarioEditado.activo && !esMismaCuenta;

  return (
    <div className={p.page}>
      <BackLink to="/configuracion/usuarios">Usuarios</BackLink>

      {!esNuevo && usuarioEditado ? (
        <CabeceraFicha
          nivel="h2"
          iniciales={iniciales(usuarioEditado.nombre)}
          titulo={usuarioEditado.nombre}
          pildora={<Pildora tono={usuarioEditado.activo ? 'success' : 'neutral'}>{usuarioEditado.activo ? 'Activa' : 'Inactiva'}</Pildora>}
          meta={`${usuarioEditado.email}${usuarioEditado.cargo ? ` · ${usuarioEditado.cargo}` : ''} · ${usuarioEditado.ultima_conexion ? `último ingreso ${fmtAcceso(usuarioEditado.ultima_conexion)}` : 'nunca ha iniciado sesión'} · creada el ${fmtFecha(usuarioEditado.creado_en)}`}
          lado={<Pildora tono={usuarioEditado.microsoft_id ? 'neutral' : 'danger'}>{usuarioEditado.microsoft_id ? 'Microsoft vinculada' : 'Sin Microsoft'}</Pildora>}
        />
      ) : (
        <div className={p.headerText}>
          <h2 className={a.seccionTitulo}>Nuevo usuario</h2>
          <span className={a.seccionAyuda}>Da acceso a una persona y elige los roles que definen qué puede hacer.</span>
        </div>
      )}

      {error && (
        <div className={p.error} role="alert">
          {error}
          {requisitosFaltantes && (
            <ul>
              {requisitosFaltantes.map((req) => (
                <li key={req}>{req}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <form className={a.formFicha} onSubmit={handleSubmit}>
        <Tarjeta titulo="Cuenta" ayuda={esNuevo ? 'Con este correo entra desde el portal AED.' : 'El correo es con el que entra desde el portal AED; no se puede cambiar.'}>
          <div className={gridCampos}>
            <Field label="Nombre" required error={fieldErrors.nombre?.[0]}>
              {(fp) => <TextInput {...fp} className={campoFicha} placeholder="Nombre y apellido" value={form.nombre} onChange={(e) => setField('nombre', e.target.value)} required />}
            </Field>
            <Field label="Correo" required={esNuevo} error={fieldErrors.email?.[0]}>
              {(fp) => <TextInput {...fp} className={campoFicha} type="email" placeholder="nombre@aed.com.co" value={form.email} onChange={(e) => setField('email', e.target.value)} required={esNuevo} disabled={!esNuevo} />}
            </Field>
            <Field label="Cargo">
              {(fp) => <TextInput {...fp} className={campoFicha} placeholder="Ej.: Residente de Obra" value={form.cargo} onChange={(e) => setField('cargo', e.target.value)} />}
            </Field>
            <Field label="Teléfono">
              {(fp) => <TextInput {...fp} className={campoFicha} placeholder="Ej.: 300 123 4567" value={form.telefono} onChange={(e) => setField('telefono', e.target.value)} />}
            </Field>
          </div>
        </Tarjeta>

        <Tarjeta titulo="Roles y acceso" ayuda="Los roles definen qué puede hacer la cuenta; las funcionalidades adicionales suman permisos solo para ella.">
          <ChipsSeleccion etiqueta="Roles" opciones={opcionesRoles} valor={form.roles} onChange={(valor) => setField('roles', valor)} />
          {fieldErrors.roles?.[0] && <p className={p.error}>{fieldErrors.roles[0]}</p>}
          <ChipsSeleccion etiqueta="Funcionalidades adicionales" ayuda="opcional" opciones={opcionesFuncionalidades} valor={form.funcionalidades_adicionales} onChange={(valor) => setField('funcionalidades_adicionales', valor)} />

          <div className={a.resumenPermisos}>
            <strong>Lo que podrá hacer con la selección actual</strong>
            {esAdminRol ? (
              <span className={a.seccionAyuda}>Acceso total al sistema (rol de administrador).</span>
            ) : permisosEfectivos.length > 0 ? (
              <span className={a.insignias}>
                {permisosEfectivos.map((slug) => (
                  <Badge key={slug} variant="info">
                    {funcionalidades[slug]?.nombre ?? slug}
                  </Badge>
                ))}
              </span>
            ) : (
              <span className={a.seccionAyuda}>Ninguna funcionalidad con los roles actuales.</span>
            )}
          </div>

          {!esNuevo && (
            <label className={a.interruptor} title={esMismaCuenta && form.activo ? 'No puedes desactivarte a ti mismo' : undefined}>
              <input type="checkbox" role="switch" checked={form.activo} disabled={esMismaCuenta && form.activo} onChange={(e) => setField('activo', e.target.checked)} />
              <span>
                <strong>Cuenta activa</strong>
                <span className={a.seccionAyuda}>Una cuenta inactiva no puede entrar a Contratación.</span>
              </span>
            </label>
          )}
        </Tarjeta>

        {!esNuevo && usuarioEditado && (
          <Tarjeta titulo="Cuenta de Microsoft" ayuda="Se vincula sola en el primer ingreso con el correo con el que se creó el usuario; aquí solo se consulta.">
            <span className={a.seccionAyuda}>
              {usuarioEditado.microsoft_id ? `Vinculada: ${usuarioEditado.microsoft_email ?? 'cuenta de Microsoft'}` : 'Todavía no ha ingresado con Microsoft.'}
            </span>
          </Tarjeta>
        )}

        <BarraAcciones
          izquierda={
            puedeEliminar ? (
              <button type="button" className={textoPeligro} onClick={handleEliminarDefinitivo} disabled={guardando || eliminando}>
                Eliminar definitivamente
              </button>
            ) : null
          }
        >
          <Button type="button" variant="secondary" onClick={() => navigate('/configuracion/usuarios')}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={guardando}>
            {guardando ? 'Guardando…' : esNuevo ? 'Crear usuario' : 'Guardar cambios'}
          </Button>
        </BarraAcciones>
      </form>
    </div>
  );
}
