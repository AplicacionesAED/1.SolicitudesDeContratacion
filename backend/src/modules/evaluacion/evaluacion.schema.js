const { z } = require('zod');
const { zDateOnly } = require('../../utils/zDateOnly');

const idParams = z.object({ id: z.coerce.number().int().positive() });
const tipoParams = z.object({ tipo: z.enum(['EI', 'ES', 'EF']) });
const idOpcional = z.coerce.number().int().positive().nullable().optional();
const texto = (max) => z.string().trim().max(max).nullable().optional();
const respuesta = z.object({ valor: z.union([z.literal('NA'), z.number(), z.null()]).optional(), aclaracion: texto(2000) });

// fecha y evaluador no vienen del formulario: los pone el servidor (hoy y la persona en sesión). El contratista sale del tercero.
const evaluacionDatos = z.object({
  tipo: z.enum(['EI', 'ES', 'EF']),
  formatoVersionId: idOpcional,
  terceroId: idOpcional,
  solicitudId: idOpcional,
  representante: texto(200),
  direccion: texto(255),
  celular: texto(60),
  correo: texto(255),
  especialidadId: idOpcional,
  areaId: idOpcional,
  frenteId: idOpcional,
  frenteTexto: texto(255),
  etapa: texto(10),
  codigoObra: texto(20),
  estadoObra: z.enum(['ACTIVO', 'SUSPENDIDO', 'INACTIVO']).nullable().optional(),
  observaciones: texto(5000),
  fortalezas: texto(5000),
  oportunidades: texto(5000),
  justificacion: texto(5000),
  respuestas: z.record(respuesta).optional(),
  finalizar: z.boolean().optional(),
});
const crearSchema = evaluacionDatos;
const actualizarSchema = evaluacionDatos.partial().omit({ tipo: true, formatoVersionId: true });

const listadoSchema = z.object({
  tipo: z.enum(['EI', 'ES', 'EF']).optional(),
  estado: z.enum(['BORRADOR', 'FINALIZADA', 'ANULADA']).optional(),
  origen: z.enum(['FORMULARIO', 'IMPORT_EXCEL', 'IMPORT_PDF', 'IMPORT_HISTORICO']).optional(),
  banda: z.enum(['MUY_CONFIABLE', 'CONFIABLE', 'ACEPTABLE', 'CRITICO']).optional(),
  q: z.string().trim().optional(),
  terceroId: z.coerce.number().int().positive().optional(),
  solicitudId: z.coerce.number().int().positive().optional(),
  frenteId: z.coerce.number().int().positive().optional(),
  proyectoId: z.coerce.number().int().positive().optional(),
  especialidadId: z.coerce.number().int().positive().optional(),
  desde: zDateOnly().optional(),
  hasta: zDateOnly().optional(),
  orden: z.enum(['fecha', 'puntaje', 'contratista', 'consecutivo', 'tipo', 'estado', 'solicitud']).optional(),
  dir: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
});

const alertaSchema = z.object({ clave: z.string().trim().min(3).max(160), atendida: z.boolean() });

const corregirImportadaSchema = z.object({
  terceroId: z.coerce.number().int().positive().optional(),
  puntaje: z.coerce.number().min(0).max(500).optional(),
  fecha: zDateOnly().optional(),
  motivo: z.string().trim().min(5, 'Escribe el motivo (mínimo 5 caracteres)').max(500),
});

const desempenoSchema = z
  .object({ terceroId: z.coerce.number().int().positive().optional(), solicitudId: z.coerce.number().int().positive().optional() })
  .refine((d) => d.terceroId || d.solicitudId, 'Indica el tercero o la solicitud');
const avisoSchema = z.object({ terceroId: z.coerce.number().int().positive() });

// Cuadro maestro y tablero.
const cuadroSchema = z.object({
  q: z.string().trim().optional(),
  especialidadId: z.coerce.number().int().positive().optional(),
  frenteId: z.coerce.number().int().positive().optional(),
  proyectoId: z.coerce.number().int().positive().optional(),
  etapa: z.string().trim().regex(/^E\d+$/).optional(),
  terceroId: z.coerce.number().int().positive().optional(),
  tipo: z.enum(['EI', 'ES', 'EF']).optional(),
  mes: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  desde: zDateOnly().optional(),
  hasta: zDateOnly().optional(),
  estadoEi: z.enum(['VIGENTE', 'POR_VENCER', 'VENCIDA', 'SIN_EI']).optional(),
  banda: z.enum(['MUY_CONFIABLE', 'CONFIABLE', 'ACEPTABLE', 'CRITICO']).optional(),
  orden: z.enum(['reciente', 'contratista', 'solicitud', 'frente', 'ei', 'vence', 'es', 'ef', 'promedio', 'empresa']).optional(),
  dir: z.enum(['asc', 'desc']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
});

// Importaciones.
const importacionTipoSchema = z.object({ tipo: z.enum(['mensual', 'pdf', 'historico']) });
const importacionAplicarSchema = z.object({
  items: z.array(z.any()).max(20000).optional(),
  hojas: z.array(z.any()).max(200).optional(),
  archivo: z.string().max(255).nullable().optional(),
  fechaCorte: zDateOnly().optional(),
});

const motivoSchema = z.object({ motivo: z.string().trim().min(5, 'Escribe el motivo (mínimo 5 caracteres)').max(500) });

const previaSchema = z.object({
  terceroId: z.coerce.number().int().positive().optional(),
  nit: z.string().optional(),
  frenteId: z.coerce.number().int().positive().optional(),
  fecha: zDateOnly().optional(),
  excluirId: z.coerce.number().int().positive().optional(),
});

const criterio = z.object({
  id: z.string().trim().max(40).optional(),
  nombre: z.string().trim().min(2).max(200),
  norma: texto(40),
  descripcion: texto(1000),
  peso: z.coerce.number().positive().max(1),
  escala: z.enum(['cero_cinco', 'uno_cinco', 'frecuencia']),
  niveles: z.array(z.object({ valor: z.coerce.number(), texto: z.string().trim().min(1).max(300) })).optional(),
});
const formatoSchema = z.object({
  nombre: z.string().trim().min(2).max(120),
  codigo: texto(40),
  puntajeMinimo: z.coerce.number().int().min(0).max(500),
  notas: texto(500),
  criterios: z.array(criterio).min(1).max(30),
});

const numero = z.coerce.number().int();
const parametrosSchema = z
  .object({
    bandas: z.object({ muyConfiable: numero, confiable: numero, aceptable: numero }).partial(),
    alertaCritica: z.object({ umbral: numero, consecutivas: numero }).partial(),
    vigenciaEi: z.object({ dias: numero, avisoDias: numero }).partial(),
    tendencia: z.object({ umbral: z.coerce.number() }).partial(),
    empresa: z.object({ nombre: z.string().trim().max(160), vistoBueno: z.string().trim().max(160) }).partial(),
  })
  .partial();

const areaCrearSchema = z.object({ nombre: z.string().trim().min(2).max(120) });
const areaActualizarSchema = z.object({ nombre: z.string().trim().min(2).max(120).optional(), activa: z.boolean().optional() });

module.exports = {
  idParams,
  tipoParams,
  crearSchema,
  actualizarSchema,
  listadoSchema,
  motivoSchema,
  corregirImportadaSchema,
  alertaSchema,
  cuadroSchema,
  importacionTipoSchema,
  importacionAplicarSchema,
  desempenoSchema,
  avisoSchema,
  previaSchema,
  formatoSchema,
  parametrosSchema,
  areaCrearSchema,
  areaActualizarSchema,
};
