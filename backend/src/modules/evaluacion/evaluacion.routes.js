// Montado en /evaluaciones (ver routes/index.js). Evaluaciones de contratistas, unificadas desde la app Evaluaciones (2026-12-02).
// Permisos (utils/permisos.js): ver_evaluaciones, registrar_evaluaciones, editar_evaluaciones (corregir finalizadas y reabrir),
// anular_evaluaciones (anular y depurar) y configurar_evaluaciones (formatos, parámetros y áreas).
// Las rutas fijas (formatos, parametros, areas, previa) van antes de /:id.
const express = require('express');
const multer = require('multer');
const ApiError = require('../../utils/ApiError');
const validate = require('../../middlewares/validate');
const { requireAuth, requirePermiso } = require('../../middlewares/auth');
const controller = require('./evaluacion.controller');
const s = require('./evaluacion.schema');

const router = express.Router();
const ver = requirePermiso(['ver_evaluaciones', 'registrar_evaluaciones']);
const configurar = requirePermiso('configurar_evaluaciones');

// Importaciones: el archivo se procesa en memoria y no se guarda.
const subida = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const esPdf = req.params.tipo === 'pdf';
    const valido = esPdf ? /\.pdf$/i.test(file.originalname) : /\.(xlsx|xls|xlsm)$/i.test(file.originalname);
    cb(valido ? null : new ApiError(422, esPdf ? 'El archivo debe ser un PDF' : 'El archivo debe ser un Excel (.xlsx o .xls)'), valido);
  },
});

router.use(requireAuth);

// Aviso al elegir contratista en una solicitud: cualquier autenticado (no necesita permisos de evaluaciones).
router.get('/aviso', validate(s.avisoSchema, 'query'), controller.aviso);

// Formatos: los vigentes y una versión puntual los lee quien ve evaluaciones (el formulario los usa); el resto, quien configura.
router.get('/formatos', ver, controller.formatosVigentes);
router.get('/formatos/version/:id', ver, validate(s.idParams, 'params'), controller.formatoVersion);
router.post('/formatos/version/:id/activar', configurar, validate(s.idParams, 'params'), controller.formatoActivar);
router.get('/formatos/:tipo/versiones', configurar, validate(s.tipoParams, 'params'), controller.formatoVersiones);
router.post('/formatos/:tipo/versiones', configurar, validate(s.tipoParams, 'params'), validate(s.formatoSchema), controller.formatoNuevaVersion);

router.get('/parametros', ver, controller.verParametros);
router.put('/parametros', configurar, validate(s.parametrosSchema), controller.guardarParametros);

router.get('/areas', ver, controller.listarAreas);
router.post('/areas', configurar, validate(s.areaCrearSchema), controller.crearArea);
router.put('/areas/:id', configurar, validate(s.idParams, 'params'), validate(s.areaActualizarSchema), controller.actualizarArea);
router.delete('/areas/:id', configurar, validate(s.idParams, 'params'), controller.eliminarArea);

router.get('/cuadro', ver, validate(s.cuadroSchema, 'query'), controller.verCuadro);
router.get('/cuadro/exportar', requirePermiso('exportar_evaluaciones'), validate(s.cuadroSchema, 'query'), controller.exportarCuadro);
router.get('/resumen', ver, controller.resumenInicio);
router.post('/alertas/atencion', requirePermiso('registrar_evaluaciones'), validate(s.alertaSchema), controller.marcarAlerta);
router.get('/tablero', ver, validate(s.cuadroSchema, 'query'), controller.verTablero);

router.get('/importaciones', requirePermiso('importar_evaluaciones'), controller.historialImportaciones);
router.post('/importaciones/:tipo/previsualizar', requirePermiso('importar_evaluaciones'), validate(s.importacionTipoSchema, 'params'), subida.single('archivo'), controller.previsualizarImportacion);
router.post('/importaciones/:tipo/aplicar', requirePermiso('importar_evaluaciones'), validate(s.importacionTipoSchema, 'params'), validate(s.importacionAplicarSchema), controller.aplicarImportacion);

router.get('/', ver, validate(s.listadoSchema, 'query'), controller.listar);
router.get('/previa', ver, validate(s.previaSchema, 'query'), controller.previa);
router.get('/opciones', ver, controller.opciones);
router.get('/desempeno', ver, validate(s.desempenoSchema, 'query'), controller.desempeno);
router.post('/', requirePermiso('registrar_evaluaciones'), validate(s.crearSchema), controller.crear);
router.get('/:id', ver, validate(s.idParams, 'params'), controller.detalle);
router.patch('/:id', requirePermiso(['registrar_evaluaciones', 'editar_evaluaciones']), validate(s.idParams, 'params'), validate(s.actualizarSchema), controller.actualizar);
router.patch('/:id/importada', requirePermiso('editar_evaluaciones'), validate(s.idParams, 'params'), validate(s.corregirImportadaSchema), controller.corregirImportada);
router.post('/:id/reabrir', requirePermiso('editar_evaluaciones'), validate(s.idParams, 'params'), validate(s.motivoSchema), controller.reabrir);
router.post('/:id/anular', requirePermiso('anular_evaluaciones'), validate(s.idParams, 'params'), validate(s.motivoSchema), controller.anular);
router.delete('/:id', requirePermiso(['registrar_evaluaciones', 'anular_evaluaciones']), validate(s.idParams, 'params'), controller.eliminar);

module.exports = router;
