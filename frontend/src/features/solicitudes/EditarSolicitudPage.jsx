import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getSolicitud } from '../../api/solicitudes.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { usuarioTienePermiso } from '../../utils/permisos.js';
import { CargaDetalle, ErrorCarga, RegistroNoEncontrado, SinPermiso } from '../../components/estados/index.js';
import { SolicitudForm } from './SolicitudForm.jsx';
import { SolicitudFormV2 } from './SolicitudFormV2.jsx';

export function EditarSolicitudPage() {
  const { id } = useParams();
  const { usuario } = useAuth();
  const [solicitud, setSolicitud] = useState(null);
  const [errorCarga, setErrorCarga] = useState(null);

  function cargar() {
    setErrorCarga(null);
    getSolicitud(id)
      .then((res) => setSolicitud(res.data))
      .catch((err) => setErrorCarga(err));
  }

  useEffect(cargar, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!solicitud && errorCarga) {
    if (errorCarga.status === 403) return <SinPermiso />;
    const listado = usuarioTienePermiso(usuario, 'ver_solicitudes_directas') ? '/solicitudes-directas' : usuarioTienePermiso(usuario, 'ver_solicitudes_indirectas') ? '/solicitudes-indirectas' : '/';
    if (errorCarga.status === 404 || errorCarga.status === 400) {
      return <RegistroNoEncontrado titulo="Esta solicitud no existe o fue eliminada" texto="Revisa el número o búscala en la lista." volverA={listado} textoVolver={listado === '/' ? 'Ir al inicio' : 'Volver a solicitudes'} />;
    }
    return <ErrorCarga titulo="No se pudo cargar la solicitud." mensaje={errorCarga.message} onReintentar={cargar} />;
  }
  if (!solicitud) return <CargaDetalle />;
  // Directa se edita con el formulario V2 (mismo payload); los históricos importados siguen con el de siempre, igual que al importarlos.
  const Formulario = solicitud.categoria === 'DIRECTA' && !solicitud.importadoHistorico ? SolicitudFormV2 : SolicitudForm;
  return <Formulario tipoSolicitud={solicitud.tipo} categoria={solicitud.categoria} isEdit initialData={solicitud} />;
}
