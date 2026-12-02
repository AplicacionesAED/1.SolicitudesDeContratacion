const asyncHandler = require('../../utils/asyncHandler');
const { ok, created, noContent } = require('../../utils/ApiResponse');
const service = require('./evaluacion.service');
const formatos = require('./evaluacionFormato.service');
const catalogo = require('./evaluacionCatalogo.service');
const tablero = require('./evaluacionTablero.service');
const importaciones = require('./evaluacionImportacion.service');
const ApiError = require('../../utils/ApiError');

// ── Evaluaciones ──
const listar = asyncHandler(async (req, res) => ok(res, await service.listar(req.query, req.usuario)));
const previa = asyncHandler(async (req, res) => ok(res, await service.previa(req.query)));
const opciones = asyncHandler(async (req, res) => ok(res, await service.opciones()));
const desempeno = asyncHandler(async (req, res) => ok(res, await service.desempeno(req.query, req.usuario)));
const aviso = asyncHandler(async (req, res) => ok(res, await service.aviso(req.query.terceroId)));
const detalle = asyncHandler(async (req, res) => ok(res, await service.detalle(req.params.id)));
const crear = asyncHandler(async (req, res) => {
  const { finalizar, ...datos } = req.body;
  created(res, await service.crear(datos, req.usuario, { finalizar: Boolean(finalizar) }));
});
const actualizar = asyncHandler(async (req, res) => {
  const { finalizar, ...datos } = req.body;
  ok(res, await service.actualizar(req.params.id, datos, req.usuario, { finalizar: Boolean(finalizar) }));
});
const corregirImportada = asyncHandler(async (req, res) => ok(res, await service.corregirImportada(req.params.id, req.body, req.usuario)));
const reabrir = asyncHandler(async (req, res) => ok(res, await service.reabrir(req.params.id, req.body.motivo, req.usuario)));
const anular = asyncHandler(async (req, res) => ok(res, await service.anular(req.params.id, req.body.motivo, req.usuario)));
const eliminar = asyncHandler(async (req, res) => {
  await service.eliminar(req.params.id, req.usuario);
  noContent(res);
});

// ── Formatos ──
const formatosVigentes = asyncHandler(async (req, res) => ok(res, await formatos.vigentes()));
const formatoVersiones = asyncHandler(async (req, res) => ok(res, await formatos.versiones(req.params.tipo)));
const formatoVersion = asyncHandler(async (req, res) => ok(res, formatos.serializar(await formatos.obtener(req.params.id))));
const formatoNuevaVersion = asyncHandler(async (req, res) => created(res, await formatos.nuevaVersion(req.params.tipo, req.body, req.usuario)));
const formatoActivar = asyncHandler(async (req, res) => ok(res, await formatos.activar(req.params.id)));

// ── Parámetros y áreas ──
const verParametros = asyncHandler(async (req, res) => ok(res, await catalogo.parametros()));
const guardarParametros = asyncHandler(async (req, res) => ok(res, await catalogo.actualizarParametros(req.body)));
const listarAreas = asyncHandler(async (req, res) => ok(res, await catalogo.listarAreas({ incluirInactivas: req.query.todas === 'true' })));
const crearArea = asyncHandler(async (req, res) => created(res, await catalogo.crearArea(req.body)));
const actualizarArea = asyncHandler(async (req, res) => ok(res, await catalogo.actualizarArea(req.params.id, req.body)));
const eliminarArea = asyncHandler(async (req, res) => {
  await catalogo.eliminarArea(req.params.id);
  noContent(res);
});

// ── Cuadro maestro y tablero ──
const verCuadro = asyncHandler(async (req, res) => ok(res, await tablero.cuadro(req.query)));
const exportarCuadro = asyncHandler(async (req, res) => {
  const { buffer, nombre } = await tablero.exportarCuadro(req.query);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${nombre}"`);
  res.send(Buffer.from(buffer));
});
const marcarAlerta = asyncHandler(async (req, res) => ok(res, await tablero.marcarAlerta(req.body.clave, req.body.atendida, req.usuario)));
const resumenInicio = asyncHandler(async (req, res) => ok(res, await tablero.resumenInicio(req.usuario)));
const verTablero = asyncHandler(async (req, res) => ok(res, await tablero.tablero(req.query)));

// ── Importaciones ──
const historialImportaciones = asyncHandler(async (req, res) => ok(res, await importaciones.historial()));
const previsualizarImportacion = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(422, 'Adjunta un archivo');
  // multer entrega el nombre en latin1: se pasa a UTF-8 para conservar tildes.
  const nombre = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
  ok(res, await importaciones.previsualizar[req.params.tipo](req.file.buffer, nombre));
});
const aplicarImportacion = asyncHandler(async (req, res) => ok(res, await importaciones.aplicar[req.params.tipo](req.body, req.usuario, req.body.archivo ?? null)));

module.exports = {
  verCuadro,
  exportarCuadro,
  verTablero,
  resumenInicio,
  marcarAlerta,
  historialImportaciones,
  previsualizarImportacion,
  aplicarImportacion,
  listar,
  opciones,
  desempeno,
  aviso,
  previa,
  detalle,
  crear,
  actualizar,
  reabrir,
  corregirImportada,
  anular,
  eliminar,
  formatosVigentes,
  formatoVersiones,
  formatoVersion,
  formatoNuevaVersion,
  formatoActivar,
  verParametros,
  guardarParametros,
  listarAreas,
  crearArea,
  actualizarArea,
  eliminarArea,
};
