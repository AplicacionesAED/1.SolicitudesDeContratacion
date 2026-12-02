// Hooks de las pantallas de evaluaciones (traídos de la app Evaluaciones, unificación 2026-12-02).
import { useCallback, useEffect, useRef, useState } from 'react';
import { evaluacionesApi, parametrosApi } from '../../../api/evaluaciones.js';

// Carga datos de la API y expone { data, meta, cargando, error, recargar }. `deps` decide cuándo se vuelve a pedir. Una respuesta vieja
// que llega después de una más nueva se descarta.
export function useCarga(pedir, deps = []) {
  const [estado, setEstado] = useState({ data: null, meta: null, cargando: true, error: null });
  const turno = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cargar = useCallback(pedir, deps);

  const recargar = useCallback(() => {
    const mio = ++turno.current;
    setEstado((e) => ({ ...e, cargando: true, error: null }));
    return cargar()
      .then((res) => {
        if (mio === turno.current) setEstado({ data: res.data, meta: res.meta, cargando: false, error: null });
      })
      .catch((err) => {
        if (mio === turno.current) setEstado((e) => ({ ...e, cargando: false, error: err }));
      });
  }, [cargar]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  return { ...estado, recargar };
}

// Valor con retardo (para buscadores).
export function useRetardo(valor, ms = 350) {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setV(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return v;
}

// Parámetros (bandas del semáforo, alerta crítica…), pedidos una vez por carga de página.
let cacheParametros = null;
export function useParametros() {
  const [prm, setPrm] = useState(cacheParametros);
  useEffect(() => {
    if (cacheParametros) return;
    parametrosApi.ver().then((r) => {
      cacheParametros = r.data;
      setPrm(r.data);
    });
  }, []);
  return prm;
}
export const limpiarParametros = () => {
  cacheParametros = null;
};

// Terceros, solicitudes completadas (los contratos evaluables), frentes, especialidades y áreas para los selectores.
const VACIAS = { terceros: [], solicitudes: [], frentes: [], proyectos: [], especialidades: [], areas: [] };
let cacheOpciones = null;
export function useOpciones() {
  const [datos, setDatos] = useState(cacheOpciones ?? VACIAS);
  useEffect(() => {
    if (cacheOpciones) return;
    evaluacionesApi.opciones().then((r) => {
      cacheOpciones = r.data;
      setDatos(r.data);
    });
  }, []);
  return datos;
}
export const limpiarOpciones = () => {
  cacheOpciones = null;
};
