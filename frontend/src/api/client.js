// Wrapper fetch compartido -- base URL, error shape, y el refresh automático
// del access_token (ver "Login y autenticación" en ARQUITECTURA-FRONTEND.md).
// `credentials: 'include'` en cada request es obligatorio: sin eso las
// cookies de sesión (solind_access_token/solind_refresh_token) no viajan,
// porque backend (localhost:3021) y frontend (localhost:5193) son orígenes
// distintos para efectos de CORS aunque compartan host.
//
// El `/api` es obligatorio -- backend/src/app.js monta TODAS las rutas ahí
// (Fase de corte a producción): en un despliegue de un solo contenedor, el
// mismo proceso sirve el build del frontend bajo el mismo origen, y varias
// rutas de API (`/solicitudes/:id`, `/terceros/:id`) coinciden exactamente
// con una página real del frontend -- sin el prefijo, un refresh del
// navegador en esa página le pegaría al JSON de la API en vez de servir el
// SPA. Dev y producción usan el mismo prefijo a propósito, para no tener un
// comportamiento distinto entre los dos.
// En el build de producción el backend sirve también el frontend (mismo origen), así
// que la API vive en una ruta relativa al prefijo de la app: "/api" standalone, o
// "/solicitudes/api" detrás del gateway (BASE_URL = VITE_BASE_PATH, siempre con "/" final).
// En desarrollo (Vite :5193 y backend :3021 son orígenes distintos) apunta al backend local.
// VITE_API_URL, si se define, tiene prioridad sobre ambos.
import { MENSAJES, mensajeDeEstadoHttp } from '../components/estados/mensajes.js';
import { reportarConexion } from '../components/estados/conexion.js';

const API_BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? `${import.meta.env.BASE_URL}api` : 'http://localhost:3021/api');

// Sin limite, una peticion atascada deja el boton en "cargando" para siempre: 30 s por defecto. Descargas y subidas (fetchCrudo)
// usan TIMEOUT_LARGO_MS.
export const TIMEOUT_MS = 30000;
export const TIMEOUT_LARGO_MS = 120000;

let sessionExpiredHandler = null;
export function setSessionExpiredHandler(fn) {
  sessionExpiredHandler = fn;
}

// Modo de acceso (off | optional | required), lo fija AuthProvider al arrancar. Con el portal activo la sesion se renueva en el portal
// (ruta absoluta del gateway, mismo dominio); en `optional` si el portal no la renueva se intenta con el login propio.
let modoPortal = 'off';
export function setModoPortal(modo) {
  modoPortal = modo;
}

// Devuelve 'ok' (sesion renovada), 'invalid' (el servidor RECHAZO el refresh con un 4xx: la sesion de verdad termino, o no hay
// donde renovarla, p. ej. el 404 de /portal fuera del gateway) o 'error' (red caida, 5xx, 408/429, tiempo agotado: la sesion
// puede seguir viva, asi que NO se debe cerrar).
const renovar = (url) =>
  fetch(url, { method: 'POST', credentials: 'include', signal: AbortSignal.timeout(TIMEOUT_MS) })
    .then((res) => (res.ok ? 'ok' : res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429 ? 'invalid' : 'error'))
    .catch(() => 'error');

let refreshingPromise = null;
function refreshSession() {
  if (!refreshingPromise) {
    const propia = () => renovar(`${API_BASE_URL}/auth/refresh`);
    refreshingPromise = (modoPortal === 'off' ? propia() : renovar('/portal/api/auth/refresh').then((estado) => (estado === 'ok' || modoPortal === 'required' ? estado : propia()))).finally(() => {
      refreshingPromise = null;
    });
  }
  return refreshingPromise;
}

class ApiRequestError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// fetch con limite de tiempo y fallos de red traducidos: sin respuesta (red caida o tiempo agotado) rechaza con un
// ApiRequestError de status 0 y el mensaje amable del estandar, y avisa a la franja "Sin conexión" (components/estados).
async function fetchConLimite(url, { timeout = TIMEOUT_MS, ...options } = {}) {
  let res;
  try {
    res = await fetch(url, { credentials: 'include', ...options, signal: AbortSignal.timeout(timeout) });
  } catch (err) {
    reportarConexion(false);
    throw new ApiRequestError(err?.name === 'TimeoutError' ? MENSAJES.tiempoAgotado : MENSAJES.sinConexion, 0);
  }
  reportarConexion(true);
  return res;
}

// Para descargas y subidas que no pasan por `request` (blob, multipart): mismo manejo de red y de 5xx, tiempo largo.
// Devuelve la respuesta si no es un 5xx; los 4xx los sigue leyendo quien llama (traen el mensaje de la API).
export async function fetchCrudo(url, options = {}) {
  const res = await fetchConLimite(url, { timeout: TIMEOUT_LARGO_MS, ...options });
  if (res.status >= 500) throw new ApiRequestError(mensajeDeEstadoHttp(res.status), res.status);
  return res;
}

async function request(path, options = {}) {
  const { _retried, ...fetchOptions } = options;
  const res = await fetchConLimite(`${API_BASE_URL}${path}`, {
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
    ...fetchOptions,
  });

  if (res.status === 401 && !_retried && !path.startsWith('/auth/')) {
    const estado = await refreshSession();
    if (estado === 'ok') return request(path, { ...options, _retried: true });
    // Solo si el servidor rechazo el refresh la sesion termino de verdad. Si ni siquiera se pudo renovar (red/servidor
    // caido) no se sabe si la sesion vive: se reporta como fallo de conexion (status 0), nunca como 401.
    if (estado === 'invalid') sessionExpiredHandler?.();
    else throw new ApiRequestError(MENSAJES.sinConexion, 0);
  }

  if (res.status === 204) return { data: null };

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    // Un 5xx (o un 502 del gateway, que ni siquiera trae JSON) se muestra con el mensaje amable del estandar; el resto, con el
    // mensaje de la API (en espanol).
    const mensaje = res.status >= 500 || !body?.error?.message ? mensajeDeEstadoHttp(res.status) : body.error.message;
    throw new ApiRequestError(mensaje, res.status, body?.error?.details);
  }
  return { data: body?.data, meta: body?.meta };
}

const client = {
  get: (path) => request(path, { method: 'GET' }),
  post: (path, body) => request(path, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined }),
  put: (path, body) => request(path, { method: 'PUT', body: body !== undefined ? JSON.stringify(body) : undefined }),
  patch: (path, body) => request(path, { method: 'PATCH', body: body !== undefined ? JSON.stringify(body) : undefined }),
  delete: (path) => request(path, { method: 'DELETE' }),
};

export default client;
export { API_BASE_URL };
