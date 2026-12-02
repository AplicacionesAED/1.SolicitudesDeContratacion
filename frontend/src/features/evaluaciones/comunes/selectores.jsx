// Selectores de las evaluaciones sobre los datos de Contratación (unificación 2026-12-02): frentes agrupados por proyecto y
// especialidades. El tercero y la solicitud se eligen con el Combobox de Contratación (ver EvaluacionFormPage).
import { Select } from '../../../components/ui/Field.jsx';

// Frentes agrupados por proyecto: "BE3-111 · KALIZA 1".
export function FrenteSelect({ frentes, value, onChange, vacio = 'Sin frente', ...props }) {
  const grupos = new Map();
  for (const f of frentes) {
    const g = f.proyecto ?? 'Sin proyecto';
    if (!grupos.has(g)) grupos.set(g, []);
    grupos.get(g).push(f);
  }
  return (
    <Select value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} {...props}>
      <option value="">{vacio}</option>
      {[...grupos.entries()].map(([proyecto, lista]) => (
        <optgroup key={proyecto} label={proyecto}>
          {lista.map((f) => (
            <option key={f.id} value={f.id}>
              {f.codigo ? `${f.codigo} · ` : ''}
              {f.nombre}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );
}

// Proyecto (revisión de OpenProject, HU-21: filtrar por proyecto).
export function ProyectoSelect({ proyectos, value, onChange, vacio = 'Todos', ...props }) {
  return (
    <Select value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} {...props}>
      <option value="">{vacio}</option>
      {proyectos.map((x) => (
        <option key={x.id} value={x.id}>
          {x.nombre}
        </option>
      ))}
    </Select>
  );
}

export function EspecialidadSelect({ especialidades, value, onChange, vacio = 'Sin especialidad', ...props }) {
  return (
    <Select value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} {...props}>
      <option value="">{vacio}</option>
      {especialidades.map((e) => (
        <option key={e.id} value={e.id}>
          {e.nombre}
        </option>
      ))}
    </Select>
  );
}
