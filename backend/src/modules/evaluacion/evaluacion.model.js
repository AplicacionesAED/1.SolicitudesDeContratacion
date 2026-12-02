// Evaluaciones de contratistas (unificación con la app Evaluaciones, 2026-12-02; tablas en la migración 20261202130000).
// Una evaluación = un registro (EI inicial, ES seguimiento o EF final) sobre un TERCERO y, si aplica, la SOLICITUD completada que
// es su contrato. Guarda la versión del formato con que se calificó, las respuestas por criterio y una copia de los datos del tercero.
const { DataTypes } = require('sequelize');
const sequelize = require('../../config/db');

const TIPOS = ['EI', 'ES', 'EF'];
const ESTADOS = ['BORRADOR', 'FINALIZADA', 'ANULADA'];
const ORIGENES = ['FORMULARIO', 'IMPORT_EXCEL', 'IMPORT_PDF', 'IMPORT_HISTORICO'];
const ESTADOS_OBRA = ['ACTIVO', 'SUSPENDIDO', 'INACTIVO'];
const fechas = { underscored: true, createdAt: 'creado_en', updatedAt: 'actualizado_en' };
const decimal = (campo) => ({
  get() {
    const v = this.getDataValue(campo);
    return v === null || v === undefined ? null : Number(v);
  },
});

const Evaluacion = sequelize.define(
  'Evaluacion',
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    consecutivo: { type: DataTypes.STRING(20), allowNull: false, unique: true },
    tipo: { type: DataTypes.STRING(2), allowNull: false, validate: { isIn: [TIPOS] } },
    estado: { type: DataTypes.STRING(12), allowNull: false, defaultValue: 'BORRADOR', validate: { isIn: [ESTADOS] } },
    origen: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'FORMULARIO', validate: { isIn: [ORIGENES] } },
    formato_version_id: { type: DataTypes.INTEGER, allowNull: true },
    tercero_id: { type: DataTypes.INTEGER, allowNull: true },
    solicitud_id: { type: DataTypes.INTEGER, allowNull: true },
    contratista: { type: DataTypes.STRING(255), allowNull: false },
    nit: { type: DataTypes.STRING(30), allowNull: true },
    representante: { type: DataTypes.STRING(200), allowNull: true },
    direccion: { type: DataTypes.STRING(255), allowNull: true },
    celular: { type: DataTypes.STRING(60), allowNull: true },
    correo: { type: DataTypes.STRING(255), allowNull: true },
    especialidad_id: { type: DataTypes.INTEGER, allowNull: true },
    area_id: { type: DataTypes.INTEGER, allowNull: true },
    frente_id: { type: DataTypes.INTEGER, allowNull: true },
    frente_texto: { type: DataTypes.STRING(255), allowNull: true },
    etapa: { type: DataTypes.STRING(10), allowNull: true },
    codigo_obra: { type: DataTypes.STRING(20), allowNull: true },
    estado_obra: { type: DataTypes.STRING(12), allowNull: true },
    fecha: { type: DataTypes.DATEONLY, allowNull: false },
    evaluador_nombre: { type: DataTypes.STRING(160), allowNull: true },
    evaluador_cedula: { type: DataTypes.STRING(20), allowNull: true },
    // { [criterioId]: { valor: numero | 'NA' | null, aclaracion: string | null } }
    respuestas: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    puntaje: { type: DataTypes.DECIMAL(5, 1), allowNull: true, ...decimal('puntaje') },
    observaciones: { type: DataTypes.TEXT, allowNull: true },
    fortalezas: { type: DataTypes.TEXT, allowNull: true },
    oportunidades: { type: DataTypes.TEXT, allowNull: true },
    justificacion: { type: DataTypes.TEXT, allowNull: true },
    // Puntaje que traía el archivo importado (informe mensual), para compararlo con el recalculado.
    puntaje_archivo: { type: DataTypes.DECIMAL(6, 2), allowNull: true, ...decimal('puntaje_archivo') },
    origen_detalle: { type: DataTypes.STRING(255), allowNull: true },
    motivo_anulacion: { type: DataTypes.STRING(500), allowNull: true },
    finalizada_en: { type: DataTypes.DATE, allowNull: true },
    creado_por: { type: DataTypes.INTEGER, allowNull: true },
    actualizado_por: { type: DataTypes.INTEGER, allowNull: true },
  },
  { tableName: 'evaluaciones', ...fechas }
);

const EvaluacionHistorial = sequelize.define(
  'EvaluacionHistorial',
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    evaluacion_id: { type: DataTypes.INTEGER, allowNull: false },
    usuario_id: { type: DataTypes.INTEGER, allowNull: true },
    usuario_nombre: { type: DataTypes.STRING(160), allowNull: true },
    accion: { type: DataTypes.STRING(20), allowNull: false },
    detalle: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
  },
  { tableName: 'evaluacion_historial', underscored: true, createdAt: 'creado_en', updatedAt: false }
);

// Versión de los criterios de un formato (EI, ES o EF). Solo una por tipo es la vigente; cada evaluación guarda con qué versión se
// calificó, así cambiar criterios no altera evaluaciones ya hechas.
const EvaluacionFormatoVersion = sequelize.define(
  'EvaluacionFormatoVersion',
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    tipo: { type: DataTypes.STRING(2), allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false },
    nombre: { type: DataTypes.STRING(120), allowNull: false },
    codigo: { type: DataTypes.STRING(40), allowNull: true },
    puntaje_minimo: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 251 },
    criterios: { type: DataTypes.JSONB, allowNull: false },
    vigente: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    notas: { type: DataTypes.STRING(500), allowNull: true },
    creado_por: { type: DataTypes.INTEGER, allowNull: true },
  },
  { tableName: 'evaluacion_formato_versiones', ...fechas }
);

// Área solicitante (la EF la pide).
const EvaluacionArea = sequelize.define(
  'EvaluacionArea',
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    nombre: { type: DataTypes.STRING(120), allowNull: false, unique: true },
    activa: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { tableName: 'evaluacion_areas', ...fechas }
);

// Parámetros de las evaluaciones: bandas del semáforo, alerta crítica, vigencia de la EI, tendencia y datos del documento.
const EvaluacionParametro = sequelize.define(
  'EvaluacionParametro',
  {
    clave: { type: DataTypes.STRING(60), primaryKey: true },
    valor: { type: DataTypes.JSONB, allowNull: false },
  },
  { tableName: 'evaluacion_parametros', ...fechas }
);

// Registro de importaciones (los archivos no se guardan, solo el resumen).
const EvaluacionImportacion = sequelize.define(
  'EvaluacionImportacion',
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    tipo: { type: DataTypes.STRING(30), allowNull: false },
    archivo: { type: DataTypes.STRING(255), allowNull: true },
    resumen: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    usuario_id: { type: DataTypes.INTEGER, allowNull: true },
  },
  { tableName: 'evaluacion_importaciones', ...fechas }
);
EvaluacionImportacion.associate = (m) => {
  EvaluacionImportacion.belongsTo(m.Usuario, { foreignKey: 'usuario_id', as: 'usuario' });
};

// Alertas del tablero marcadas como atendidas (la clave incluye la fecha que originó la alerta).
const EvaluacionAlertaAtendida = sequelize.define(
  'EvaluacionAlertaAtendida',
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    clave: { type: DataTypes.STRING(160), allowNull: false, unique: true },
    usuario_id: { type: DataTypes.INTEGER, allowNull: true },
    usuario_nombre: { type: DataTypes.STRING(160), allowNull: true },
  },
  { tableName: 'evaluacion_alertas_atendidas', underscored: true, createdAt: 'creado_en', updatedAt: false }
);

Evaluacion.associate = (m) => {
  Evaluacion.belongsTo(m.EvaluacionFormatoVersion, { foreignKey: 'formato_version_id', as: 'formato' });
  Evaluacion.belongsTo(m.Tercero, { foreignKey: 'tercero_id', as: 'tercero' });
  Evaluacion.belongsTo(m.Solicitud, { foreignKey: 'solicitud_id', as: 'solicitud' });
  Evaluacion.belongsTo(m.Especialidad, { foreignKey: 'especialidad_id', as: 'especialidad' });
  Evaluacion.belongsTo(m.EvaluacionArea, { foreignKey: 'area_id', as: 'area' });
  Evaluacion.belongsTo(m.Frente, { foreignKey: 'frente_id', as: 'frente' });
  Evaluacion.belongsTo(m.Usuario, { foreignKey: 'creado_por', as: 'creador' });
  Evaluacion.hasMany(m.EvaluacionHistorial, { foreignKey: 'evaluacion_id', as: 'historial' });
};

module.exports = { Evaluacion, EvaluacionHistorial, EvaluacionFormatoVersion, EvaluacionArea, EvaluacionParametro, EvaluacionImportacion, EvaluacionAlertaAtendida, TIPOS, ESTADOS, ORIGENES, ESTADOS_OBRA };
