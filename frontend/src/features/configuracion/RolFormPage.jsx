// Crear rol con el diseno del HRMS y Cartera (migracion de diseno 2026-10-09): tarjetas por seccion (Datos del
// rol / Permisos por modulo) y barra de acciones. El arbol de permisos es compartido (ModuloPermisos.jsx).
// Rediseno 2026-12-02 (mockup "Detalle de rol"): tarjetas blancas y barra fija abajo con Cancelar / Crear rol.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, Select, TextInput } from '../../components/ui/Field.jsx';
import { BarraAcciones, Tarjeta, campoFicha, gridCampos } from '../../components/ui/Ficha.jsx';
import { createRol, listFuncionalidadesDisponibles } from '../../api/roles.js';
import { ALCANCE_SOLICITUDES_LABELS } from '../../utils/permisos.js';
import { ModuloPermisos } from './ModuloPermisos.jsx';
import p from '../../components/ui/Pagina.module.css';
import a from './AccesosLayout.module.css';

export function RolFormPage() {
  const navigate = useNavigate();
  const [nombre, setNombre] = useState('');
  const [permisos, setPermisos] = useState([]);
  const [alcance, setAlcance] = useState('FRENTE');
  const [funcionalidades, setFuncionalidades] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    listFuncionalidadesDisponibles()
      .then((res) => setFuncionalidades(res.data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      await createRol({ nombre: nombre.trim(), permisos, alcance_solicitudes: alcance });
      navigate('/configuracion/roles');
    } catch (err) {
      setError(err.message);
      setFieldErrors(err.details?.fieldErrors ?? {});
      setSaving(false);
    }
  }

  if (loading) return <p className={p.loading}>Cargando…</p>;

  return (
    <div className={p.page}>
      <BackLink to="/configuracion/roles">Roles y permisos</BackLink>
      <div className={p.headerText}>
        <h2 className={a.seccionTitulo}>Nuevo rol</h2>
        <span className={a.seccionAyuda}>Un conjunto de pantallas y el alcance de solicitudes, para asignarlo a las cuentas.</span>
      </div>

      {error && (
        <p className={p.error} role="alert">
          {error}
        </p>
      )}

      <form className={a.formFicha} onSubmit={handleSubmit}>
        <Tarjeta titulo="Datos del rol" ayuda="Cómo se verá en la lista de roles y al asignarlo a una cuenta.">
          <div className={gridCampos}>
            <Field label="Nombre del rol" required error={fieldErrors.nombre?.[0]}>
              {(fp) => <TextInput {...fp} className={campoFicha} placeholder="Ej.: Director de Obra" value={nombre} onChange={(e) => setNombre(e.target.value)} />}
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
          <ModuloPermisos value={permisos} onChange={setPermisos} funcionalidades={funcionalidades} />
        </Tarjeta>

        <BarraAcciones>
          <Button type="button" variant="secondary" onClick={() => navigate('/configuracion/roles')}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Guardando…' : 'Crear rol'}
          </Button>
        </BarraAcciones>
      </form>
    </div>
  );
}
