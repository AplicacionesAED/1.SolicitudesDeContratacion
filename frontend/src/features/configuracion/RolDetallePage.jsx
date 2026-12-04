// Detalle de un rol con el diseno del HRMS y Cartera (migracion de diseno 2026-10-09): banner de detalle, tarjetas
// por seccion y barra de acciones. No hay GET /roles/:nombre -- se busca en memoria sobre listRoles() (son ~10 filas).
// El rol de administrador (es_admin) tiene acceso total: solo se puede renombrar, sus permisos no se editan.
// Rediseno 2026-12-02 (mockup "Detalle de rol"): cabecera blanca con las cuentas del rol, tarjetas y barra fija abajo.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Select, TextInput } from '../../components/ui/Field.jsx';
import { BarraAcciones, CabeceraFicha, Pildora, Tarjeta, campoFicha, enlaceDerecha, gridCampos, textoPeligro } from '../../components/ui/Ficha.jsx';
import { listRoles, listFuncionalidadesDisponibles, updateRol, deleteRol } from '../../api/roles.js';
import { ROL_LABELS, ALCANCE_SOLICITUDES_LABELS } from '../../utils/permisos.js';
import { ModuloPermisos } from './ModuloPermisos.jsx';
import { iniciales } from './usuarioUtils.js';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado, useAvisos, useConfirmar } from '../../components/estados/index.js';
import p from '../../components/ui/Pagina.module.css';
import a from './AccesosLayout.module.css';

export function RolDetallePage() {
  const { nombre } = useParams();
  const navigate = useNavigate();
  const [rol, setRol] = useState(null);
  const [funcionalidades, setFuncionalidades] = useState({});
  const [nombreEditado, setNombreEditado] = useState('');
  const [permisos, setPermisos] = useState([]);
  const [alcance, setAlcance] = useState('FRENTE');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  // Fallo al cargar los roles (red/servidor); que el rol no exista se ve porque `rol` queda en null sin error.
  const [errorCarga, setErrorCarga] = useState(null);
  const avisos = useAvisos();
  const confirmar = useConfirmar();

  function cargar() {
    setLoading(true);
    setErrorCarga(null);
    Promise.all([listRoles(), listFuncionalidadesDisponibles()])
      .then(([rolesRes, funcRes]) => {
        const encontrado = rolesRes.data.find((r) => r.nombre === nombre);
        if (!encontrado) return;
        setFuncionalidades(funcRes.data);
        setRol(encontrado);
        setNombreEditado(encontrado.nombre);
        setPermisos(encontrado.permisos);
        setAlcance(encontrado.alcance_solicitudes);
      })
      .catch((err) => setErrorCarga(err))
      .finally(() => setLoading(false));
  }

  useEffect(cargar, [nombre]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = { alcance_solicitudes: alcance };
      if (!rol.es_admin) payload.permisos = permisos;
      if (nombreEditado.trim() !== rol.nombre) payload.nombre = nombreEditado.trim();
      await updateRol(nombre, payload);
      avisos.exito('Rol guardado');
      navigate('/configuracion/roles');
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  async function handleBorrar() {
    const ok = await confirmar({ titulo: `¿Eliminar el rol ${rol.nombre}?`, texto: 'Ninguna cuenta lo tiene asignado. Esta acción no se puede deshacer.', boton: 'Eliminar' });
    if (!ok) return;
    setSaving(true);
    try {
      await deleteRol(nombre);
      avisos.exito('Rol eliminado');
      navigate('/configuracion/roles');
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  if (loading && !rol) return <CargaDetalle />;

  if (!rol && errorCarga) {
    return (
      <div className={p.page}>
        <BackLink to="/configuracion/roles">Roles y permisos</BackLink>
        <ErrorCarga titulo="No se pudo cargar el rol." mensaje={errorCarga.message} onReintentar={cargar} />
      </div>
    );
  }
  if (!rol) return <RegistroNoEncontrado titulo="Este rol no existe o fue eliminado" texto="Revisa el enlace o búscalo en la lista." volverA="/configuracion/roles" textoVolver="Volver a roles" />;

  const puedeBorrar = !rol.es_admin && rol.total_usuarios === 0;
  const etiqueta = ROL_LABELS[rol.nombre] ?? rol.nombre;

  return (
    <div className={p.page}>
      <BackLink to="/configuracion/roles">Roles y permisos</BackLink>

      <CabeceraFicha
        nivel="h2"
        cuadrado
        iniciales={iniciales(etiqueta)}
        titulo={etiqueta}
        pildora={<Pildora tono={rol.es_admin ? 'info' : 'neutral'}>{rol.es_admin ? 'Rol del sistema' : 'Personalizado'}</Pildora>}
        meta={rol.es_admin ? 'Acceso total a todas las pantallas' : `${rol.permisos.length === 1 ? '1 permiso' : `${rol.permisos.length} permisos`} · ve ${(ALCANCE_SOLICITUDES_LABELS[rol.alcance_solicitudes] ?? '').toLowerCase()}`}
        lado={
          rol.total_usuarios > 0 ? (
            <Link to={`/configuracion/usuarios?rol=${encodeURIComponent(rol.nombre)}`} className={enlaceDerecha}>
              {rol.total_usuarios === 1 ? '1 cuenta con este rol' : `${rol.total_usuarios} cuentas con este rol`}
            </Link>
          ) : (
            <Pildora>Sin cuentas</Pildora>
          )
        }
      />

      {error && (
        <p className={p.error} role="alert">
          {error}
        </p>
      )}

      <form className={a.formFicha} onSubmit={handleSubmit}>
        <Tarjeta titulo="Datos del rol" ayuda="Al renombrarlo, las cuentas, aprobadores de frente y desvíos que lo usan lo conservan con el nombre nuevo.">
          <div className={gridCampos}>
            <Field label="Nombre del rol" required>
              {(fp) => <TextInput {...fp} className={campoFicha} placeholder="Ej.: Director de Obra" value={nombreEditado} onChange={(e) => setNombreEditado(e.target.value)} />}
            </Field>
            <Field label="Solicitudes que ve" helper="Dentro de una sección de Solicitudes a la que ya tiene acceso, cuáles filas puede ver.">
              {(fp) => (
                <Select {...fp} className={campoFicha} value={alcance} onChange={(e) => setAlcance(e.target.value)}>
                  {Object.entries(ALCANCE_SOLICITUDES_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        </Tarjeta>

        <Tarjeta titulo="Permisos por módulo" ayuda="Marca las pantallas a las que podrán entrar las cuentas con este rol.">
          {rol.es_admin ? <p className={a.seccionAyuda}>El rol de administrador tiene acceso total y no se configura por módulos.</p> : <ModuloPermisos value={permisos} onChange={setPermisos} funcionalidades={funcionalidades} />}
        </Tarjeta>

        <BarraAcciones
          izquierda={
            puedeBorrar ? (
              <button type="button" className={textoPeligro} onClick={handleBorrar} disabled={saving}>
                Eliminar rol
              </button>
            ) : null
          }
        >
          <Button type="button" variant="secondary" onClick={() => navigate('/configuracion/roles')}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </Button>
        </BarraAcciones>
      </form>
    </div>
  );
}
