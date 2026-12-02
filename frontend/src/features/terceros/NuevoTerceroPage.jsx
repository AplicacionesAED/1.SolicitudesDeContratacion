// Puerto de (app)/terceros/nuevo/page.tsx. `especialidadIds` es un array
// (0..N) -- la restricción de "máximo 3" que tiene la selección desde el
// detalle (ver TerceroDetallePage) no aplica acá, la app original tampoco la
// tenía en el form de creación.
// Rediseño 2026-12-02 (mockup "Nuevo tercero"): tarjetas de datos, representante legal y contacto a la izquierda; especialidades
// (con buscador) y los requisitos para contratar a la derecha; barra fija abajo con Cancelar / Crear tercero.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { createTercero } from '../../api/terceros.js';
import { listEspecialidades } from '../../api/especialidades.js';
import { BackLink } from '../../components/ui/BackLink.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Field, TextInput, Select } from '../../components/ui/Field.jsx';
import p from '../../components/ui/Pagina.module.css';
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
  const [buscarEsp, setBuscarEsp] = useState('');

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

  // Campo de texto con el estilo del mockup (blanco, 40 px) y su ejemplo.
  const campo = (nombre, label, ejemplo, { requerido = true, tipo = 'text', ancho = false, helper } = {}) => (
    <Field key={nombre} label={label} required={requerido} error={errores[nombre]} helper={helper} className={ancho ? extra.campoAncho : ''}>
      {(a) => <TextInput {...a} type={tipo} invalid={Boolean(errores[nombre])} className={extra.campoBlanco} placeholder={ejemplo} value={form[nombre]} onChange={(e) => handleChange(nombre, e.target.value)} />}
    </Field>
  );
  const q = buscarEsp.trim().toLowerCase();
  const especialidadesVisibles = catalogo.filter((e) => !q || e.nombre.toLowerCase().includes(q) || especialidadIds.includes(e.id));

  return (
    <div className={p.page}>
      <BackLink to="/terceros">Terceros</BackLink>
      <div className={p.headerText}>
        <h1 className={p.title}>Nuevo tercero</h1>
        <p className={p.subtitle}>Registra un contratista o proveedor. La debida diligencia y la confidencialidad llegan después desde SharePoint.</p>
      </div>

      {error && (
        <p className={p.error} role="alert">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className={extra.formNuevo}>
        <div className={p.dosColumnas}>
          <div className={extra.columna}>
            <section className={p.card}>
              <div>
                <h2 className={p.cardTitle}>Datos del tercero</h2>
                <p className={extra.ayudaCard}>Como aparece en el RUT.</p>
              </div>
              <div className={extra.formGrid}>
                {campo('razonSocial', 'Razón social', 'Ej.: Hidráulicos del Norte S.A.S', { ancho: true })}
                {campo('nit', 'NIT', '900123456-7', { helper: 'Con el dígito de verificación' })}
                <Field label="Tipo de contrato" required error={errores.tipoContrato}>
                  {(a) => (
                    <Select {...a} invalid={Boolean(errores.tipoContrato)} className={extra.campoBlanco} value={form.tipoContrato} onChange={(e) => handleChange('tipoContrato', e.target.value)}>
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

            <section className={p.card}>
              <div>
                <h2 className={p.cardTitle}>Representante legal</h2>
                <p className={extra.ayudaCard}>Se imprimen en la orden de servicio y en el contrato: sin ellos el documento sale incompleto.</p>
              </div>
              <div className={extra.formGrid}>
                {campo('representanteLegal', 'Nombre completo', 'Ej.: Óscar Ballestas Pérez')}
                {campo('cedulaRepresentante', 'Cédula', 'Ej.: 1047123456')}
                {campo('correoFirma', 'Correo para firma', 'firma@empresa.com', { tipo: 'email' })}
                {campo('telefonoRepresentante', 'Teléfono', 'Ej.: 300 123 4567')}
                {campo('direccionRepresentante', 'Dirección', 'Calle, número y ciudad')}
              </div>
            </section>

            <section className={p.card}>
              <div>
                <h2 className={p.cardTitle}>
                  Contacto comercial <span className={extra.opcional}>· opcional</span>
                </h2>
                <p className={extra.ayudaCard}>A quién llamar para cotizaciones y entregas.</p>
              </div>
              <div className={extra.formGrid}>
                {campo('nombreContacto', 'Nombre', 'Persona de contacto comercial', { requerido: false })}
                {campo('telefonoContacto', 'Teléfono', 'Ej.: 300 123 4567', { requerido: false })}
                {campo('correoContacto', 'Correo', 'contacto@empresa.com', { requerido: false, tipo: 'email' })}
              </div>
            </section>
          </div>

          <aside className={p.lateral}>
            <section className={p.card}>
              <div className={p.cardHeader}>
                <h2 className={p.cardTitle}>Especialidades</h2>
                <span className={extra.ayudaCard}>{especialidadIds.length === 1 ? '1 elegida' : `${especialidadIds.length} elegidas`}</span>
              </div>
              {catalogo.length > 0 ? (
                <>
                  <label className={extra.buscarEsp}>
                    <Search size={16} aria-hidden="true" />
                    <input type="search" aria-label="Buscar especialidad" placeholder="Buscar especialidad…" value={buscarEsp} onChange={(e) => setBuscarEsp(e.target.value)} />
                  </label>
                  <div className={extra.chips}>
                    {especialidadesVisibles.map((e) => {
                      const elegida = especialidadIds.includes(e.id);
                      return (
                        <button key={e.id} type="button" aria-pressed={elegida} className={`${extra.chipElegible} ${elegida ? extra.chipElegido : ''}`} onClick={() => toggleEspecialidad(e.id)}>
                          {elegida && '✓ '}
                          {e.nombre}
                        </button>
                      );
                    })}
                    {especialidadesVisibles.length === 0 && <span className={extra.ayudaCard}>Ninguna coincide.</span>}
                  </div>
                </>
              ) : (
                <p className={extra.ayudaCard}>Todavía no hay especialidades en el catálogo.</p>
              )}
              <Link to="/terceros/especialidades" className={extra.enlaceChico}>
                ¿No está la que buscas? Administrar especialidades
              </Link>
            </section>

            <section className={`${p.card} ${extra.cardGris}`}>
              <h2 className={extra.tituloChico}>Para que se pueda contratar</h2>
              <ol className={extra.pasos}>
                <li>Debida diligencia aprobada (llega de SharePoint)</li>
                <li>Acuerdo de confidencialidad firmado</li>
                <li>SAGRILAFT vigente</li>
              </ol>
              <p className={extra.ayudaCard}>
                Mientras tanto queda como <strong className={extra.noDisponible}>No disponible</strong> en el directorio.
              </p>
            </section>
          </aside>
        </div>

        <div className={extra.barraAcciones}>
          <span className={extra.ayudaCard}>
            Los campos con <span className={extra.asterisco}>*</span> son obligatorios.
          </span>
          <span className={extra.espacio} />
          <Button type="button" variant="secondary" onClick={() => navigate('/terceros')} disabled={guardando}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={guardando}>
            {guardando ? 'Creando…' : 'Crear tercero'}
          </Button>
        </div>
      </form>
    </div>
  );
}
