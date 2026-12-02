// Evaluaciones de contratistas (unificación con la app Evaluaciones, 2026-12-02). Todo cuelga de /evaluaciones en el backend.
import client, { API_BASE_URL } from './client.js';

const query = (params = {}) => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  const s = q.toString();
  return s ? `?${s}` : '';
};

export const evaluacionesApi = {
  listar: (f) => client.get(`/evaluaciones${query(f)}`),
  opciones: () => client.get('/evaluaciones/opciones'),
  resumen: () => client.get('/evaluaciones/resumen'),
  desempeno: (f) => client.get(`/evaluaciones/desempeno${query(f)}`),
  aviso: (terceroId) => client.get(`/evaluaciones/aviso${query({ terceroId })}`),
  detalle: (id) => client.get(`/evaluaciones/${id}`),
  previa: (f) => client.get(`/evaluaciones/previa${query(f)}`),
  crear: (d) => client.post('/evaluaciones', d),
  actualizar: (id, d) => client.patch(`/evaluaciones/${id}`, d),
  corregirImportada: (id, d) => client.patch(`/evaluaciones/${id}/importada`, d),
  reabrir: (id, motivo) => client.post(`/evaluaciones/${id}/reabrir`, { motivo }),
  anular: (id, motivo) => client.post(`/evaluaciones/${id}/anular`, { motivo }),
  eliminar: (id) => client.delete(`/evaluaciones/${id}`),
};

export const formatosApi = {
  vigentes: () => client.get('/evaluaciones/formatos'),
  version: (id) => client.get(`/evaluaciones/formatos/version/${id}`),
  versiones: (tipo) => client.get(`/evaluaciones/formatos/${tipo}/versiones`),
  nuevaVersion: (tipo, d) => client.post(`/evaluaciones/formatos/${tipo}/versiones`, d),
  activar: (id) => client.post(`/evaluaciones/formatos/version/${id}/activar`),
};

export const parametrosApi = {
  ver: () => client.get('/evaluaciones/parametros'),
  guardar: (d) => client.put('/evaluaciones/parametros', d),
};

export const areasApi = {
  listar: (todas = false) => client.get(`/evaluaciones/areas${todas ? '?todas=true' : ''}`),
  crear: (d) => client.post('/evaluaciones/areas', d),
  actualizar: (id, d) => client.put(`/evaluaciones/areas/${id}`, d),
  eliminar: (id) => client.delete(`/evaluaciones/areas/${id}`),
};

// Cuadro maestro, tablero e importaciones (fase 5). La subida y la descarga no pasan por client.js: ese wrapper fuerza
// Content-Type JSON (rompe el multipart) y no sabe guardar un archivo (mismo motivo que api/upload.js).
async function errorDe(res) {
  const body = await res.json().catch(() => null);
  const err = new Error(body?.error?.message ?? 'Error de red');
  err.details = body?.error?.details;
  return err;
}

export const tableroApi = {
  cuadro: (f) => client.get(`/evaluaciones/cuadro${query(f)}`),
  tablero: (f) => client.get(`/evaluaciones/tablero${query(f)}`),
  marcarAlerta: (clave, atendida) => client.post('/evaluaciones/alertas/atencion', { clave, atendida }),
  exportarCuadro: async (f) => {
    const res = await fetch(`${API_BASE_URL}/evaluaciones/cuadro/exportar${query(f)}`, { credentials: 'include' });
    if (!res.ok) throw await errorDe(res);
    const nombre = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'evaluaciones_contratistas.xlsx';
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};

export const importacionesApi = {
  historial: () => client.get('/evaluaciones/importaciones'),
  previsualizar: async (tipo, archivo) => {
    const form = new FormData();
    form.append('archivo', archivo);
    const res = await fetch(`${API_BASE_URL}/evaluaciones/importaciones/${tipo}/previsualizar`, { method: 'POST', credentials: 'include', body: form });
    if (!res.ok) throw await errorDe(res);
    return { data: (await res.json()).data };
  },
  aplicar: (tipo, datos) => client.post(`/evaluaciones/importaciones/${tipo}/aplicar`, datos),
};
