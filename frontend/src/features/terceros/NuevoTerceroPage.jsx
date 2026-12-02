// Puerto de (app)/terceros/nuevo/page.tsx. `especialidadIds` es un array
// (0..N) -- la restricción de "máximo 3" que tiene la selección desde el
// detalle (ver TerceroDetallePage) no aplica acá, la app original tampoco la
// tenía en el form de creación.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createTercero } from '../../api/terceros.js';
import { listEspecialidades } from '../../api/especialidades.js';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, TextInput, Select } from '../../components/ui/Field.jsx';
import styles from '../configuracion/Usuarios.module.css';
import extra from './Terceros.module.css';

const TIPO_CONTRATO_OPTIONS = [
  { value: 'OBRA', label: 'Otros Servicios' },
  { value: 'DISENO', label: 'Diseño' },
  { value: 'SERVICIOS', label: 'Servicios' },
];

const NIT_REGEX = /^\d{6,10}-\d$/;

const VACIO = {
  razonSocial: '',
  nit: '',
  representanteLegal: '',
  cedulaRepresentante: '',
  correoFirma: '',
  direccionRepresentante: '',
  telefonoRepresentante: '',
  nombreContacto: '',
  telefonoContacto: '',
  correoContacto: '',
  tipoContrato: '',
};

export function NuevoTerceroPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState(VACIO);
  const [errores, setErrores] = useState({});
  const [especialidadIds, setEspecialidadIds] = useState([]);
  const [catalogo, setCatalogo] = useState([]);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    listEspecialidades().then((res) => setCatalogo(res.data));
  }, []);

  function handleChange(campo, valor) {
    setForm((prev) => ({ ...prev, [campo]: valor }));
    setErrores((prev) => {
      if (!prev[campo]) return prev;
      const next = { ...prev };
      delete next[campo];
      return next;
    });
  }

  function toggleEspecialidad(id) {
    setEspecialidadIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function validar() {
    const nuevos = {};
    if (!form.razonSocial.trim()) nuevos.razonSocial = 'La razón social es obligatoria';
    if (!form.nit.trim()) nuevos.nit = 'El NIT es obligatorio';
    else if (!NIT_REGEX.test(form.nit.trim())) nuevos.nit = 'Formato inválido. Use XXXXXXXXX-X (ej. 900123456-7)';
    if (!form.representanteLegal.trim()) nuevos.representanteLegal = 'El representante legal es obligatorio';
    if (!form.cedulaRepresentante.trim()) nuevos.cedulaRepresentante = 'La cédula del RL es obligatoria';
    if (!form.correoFirma.trim()) nuevos.correoFirma = 'El correo de firma es obligatorio';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.correoFirma)) nuevos.correoFirma = 'Correo electrónico inválido';
    if (!form.direccionRepresentante.trim()) nuevos.direccionRepresentante = 'La dirección es obligatoria';
    if (!form.telefonoRepresentante.trim()) nuevos.telefonoRepresentante = 'El teléfono es obligatorio';
    if (!form.tipoContrato) nuevos.tipoContrato = 'Selecciona el tipo de contrato';
    setErrores(nuevos);
    return Object.keys(nuevos).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    if (!validar()) return;
    setGuardando(true);
    try {
      const res = await createTercero({
        ...form,
        nombreContacto: form.nombreContacto || undefined,
        telefonoContacto: form.telefonoContacto || undefined,
        correoContacto: form.correoContacto || undefined,
        especialidadIds,
      });
      navigate(`/terceros/${res.data.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className={styles.page}>
      <BackLink to="/terceros">Terceros</BackLink>
      <div>
        <h1 className={styles.title}>Nuevo tercero</h1>
        <p className={styles.subtitle}>Registra un proveedor o contratista. La debida diligencia se completa después, desde su ficha.</p>
      </div>

      {error && (
        <div className={styles.errorBanner} role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className={styles.formStack}>
        <section className={styles.sectionCard}>
          <div>
            <h2 className={styles.sectionTitle}>Datos del tercero</h2>
          </div>
          <div className={styles.row}>
            <Field className="fieldMd" label="Razón social" required error={errores.razonSocial}>
              {(p) => <TextInput {...p} placeholder="Ej.: Construcciones del Caribe S.A.S" value={form.razonSocial} onChange={(e) => handleChange('razonSocial', e.target.value)} />}
            </Field>
            <Field className="fieldMd" label="NIT" required error={errores.nit} helper="Formato: 900123456-7">
              {(p) => <TextInput {...p} placeholder="900123456-7" value={form.nit} onChange={(e) => handleChange('nit', e.target.value)} />}
            </Field>
            <Field className="fieldMd" label="Tipo de contrato" required error={errores.tipoContrato}>
              {(p) => (
                <Select {...p} value={form.tipoContrato} onChange={(e) => handleChange('tipoContrato', e.target.value)}>
                  <option value="">Selecciona un tipo</option>
                  {TIPO_CONTRATO_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        </section>

        <section className={styles.sectionCard}>
          <div>
            <h2 className={styles.sectionTitle}>Representante legal</h2>
          </div>
          <div className={styles.row}>
            <Field className="fieldMd" label="Nombre del representante legal" required error={errores.representanteLegal}>
              {(p) => <TextInput {...p} placeholder="Nombre completo" value={form.representanteLegal} onChange={(e) => handleChange('representanteLegal', e.target.value)} />}
            </Field>
            <Field className="fieldMd" label="Cédula del RL" required error={errores.cedulaRepresentante}>
              {(p) => <TextInput {...p} placeholder="Ej.: 1047123456" value={form.cedulaRepresentante} onChange={(e) => handleChange('cedulaRepresentante', e.target.value)} />}
            </Field>
            <Field className="fieldMd" label="Correo para firma" required error={errores.correoFirma}>
              {(p) => <TextInput {...p} type="email" placeholder="firma@empresa.com" value={form.correoFirma} onChange={(e) => handleChange('correoFirma', e.target.value)} />}
            </Field>
            <Field className="fieldMd" label="Dirección del RL" required error={errores.direccionRepresentante}>
              {(p) => <TextInput {...p} placeholder="Calle, número y ciudad" value={form.direccionRepresentante} onChange={(e) => handleChange('direccionRepresentante', e.target.value)} />}
            </Field>
            <Field className="fieldMd" label="Teléfono del RL" required error={errores.telefonoRepresentante}>
              {(p) => <TextInput {...p} placeholder="Ej.: 300 123 4567" value={form.telefonoRepresentante} onChange={(e) => handleChange('telefonoRepresentante', e.target.value)} />}
            </Field>
          </div>
        </section>

        <section className={styles.sectionCard}>
          <div>
            <h2 className={styles.sectionTitle}>Contacto comercial</h2>
            <p className={styles.sectionHint}>Información opcional de contacto.</p>
          </div>
          <div className={styles.row}>
            <Field className="fieldMd" label="Nombre del contacto">
              {(p) => <TextInput {...p} placeholder="Persona de contacto comercial" value={form.nombreContacto} onChange={(e) => handleChange('nombreContacto', e.target.value)} />}
            </Field>
            <Field className="fieldMd" label="Teléfono del contacto">
              {(p) => <TextInput {...p} placeholder="Ej.: 300 123 4567" value={form.telefonoContacto} onChange={(e) => handleChange('telefonoContacto', e.target.value)} />}
            </Field>
            <Field className="fieldMd" label="Correo del contacto">
              {(p) => <TextInput {...p} type="email" placeholder="contacto@empresa.com" value={form.correoContacto} onChange={(e) => handleChange('correoContacto', e.target.value)} />}
            </Field>
          </div>
        </section>

        {catalogo.length > 0 && (
          <section className={styles.sectionCard}>
            <div>
              <h2 className={styles.sectionTitle}>Especialidades</h2>
              <p className={styles.sectionHint}>Selecciona las que apliquen (opcional).</p>
            </div>
            <div className={extra.chips}>
              {catalogo.map((e) => {
                const seleccionada = especialidadIds.includes(e.id);
                return (
                  <label key={e.id} className={`${extra.chip} ${extra.chipSelectable} ${seleccionada ? extra.chipSelected : ''}`}>
                    <input type="checkbox" checked={seleccionada} onChange={() => toggleEspecialidad(e.id)} />
                    {e.nombre}
                  </label>
                );
              })}
            </div>
          </section>
        )}

        <div className={styles.actions}>
          <Button type="button" variant="secondary" onClick={() => navigate('/terceros')} disabled={guardando}>
            Cancelar
          </Button>
          <div className={styles.actionsEnd}>
            <Button type="submit" variant="primary" disabled={guardando}>
              {guardando ? 'Guardando...' : 'Guardar tercero'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
