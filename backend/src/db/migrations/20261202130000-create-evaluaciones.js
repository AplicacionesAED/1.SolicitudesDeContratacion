'use strict';

// 2026-12-02, unificación con la app Evaluaciones de Contratistas (fase 2): las evaluaciones EI (inicial), ES (seguimiento) y EF
// (final) pasan a vivir en Contratación. Diferencias con la app original (ver docs de la unificación en CLAUDE.md):
// - Se evalúa a un TERCERO (`tercero_id`); ya no hay tabla de proveedores propia.
// - El contrato es la SOLICITUD completada (`solicitud_id`); ya no hay tabla de contratos propia.
// - El frente es el de Contratación (`frentes`, con su `codigo` de obra desde la migración 20261202120000).
// Las tablas de apoyo llevan el prefijo `evaluacion_` para no confundirse con las de Solicitudes (áreas, parámetros, formatos y el
// contador de consecutivos `TIPO-AÑO-NNNN`). Datos iniciales: formatos EI/ES/EF v1, áreas solicitantes y parámetros, del prototipo.
// Idempotente: crea solo lo que falte y siembra solo tablas vacías.
const formatos = require('../datos/evaluacion-formatos.json');
const areas = require('../datos/evaluacion-areas.json');

const PARAMETROS = {
  bandas: { muyConfiable: 400, confiable: 321, aceptable: 251 },
  alertaCritica: { umbral: 300, consecutivas: 2 },
  vigenciaEi: { dias: 365, avisoDias: 60 },
  tendencia: { umbral: 2 },
  empresa: { nombre: 'AED CONSTRUCTORES S.A.S.', vistoBueno: 'Visto Bueno / Gerencia de Compras' },
};

module.exports = {
  async up(queryInterface, Sequelize) {
    const tablas = new Set((await queryInterface.showAllTables()).map((t) => (typeof t === 'string' ? t : t.tableName)));
    const fechas = {
      creado_en: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('NOW()') },
      actualizado_en: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('NOW()') },
    };
    const fk = (tabla, onDelete = 'SET NULL') => ({ type: Sequelize.INTEGER, allowNull: true, references: { model: tabla, key: 'id' }, onUpdate: 'CASCADE', onDelete });

    if (!tablas.has('evaluacion_areas')) {
      await queryInterface.createTable('evaluacion_areas', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        nombre: { type: Sequelize.STRING(120), allowNull: false, unique: true },
        activa: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
        ...fechas,
      });
    }

    if (!tablas.has('evaluacion_parametros')) {
      await queryInterface.createTable('evaluacion_parametros', {
        clave: { type: Sequelize.STRING(60), primaryKey: true },
        valor: { type: Sequelize.JSONB, allowNull: false },
        ...fechas,
      });
    }

    if (!tablas.has('evaluacion_formato_versiones')) {
      await queryInterface.createTable('evaluacion_formato_versiones', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        tipo: { type: Sequelize.STRING(2), allowNull: false },
        version: { type: Sequelize.INTEGER, allowNull: false },
        nombre: { type: Sequelize.STRING(120), allowNull: false },
        codigo: { type: Sequelize.STRING(40), allowNull: true },
        puntaje_minimo: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 251 },
        criterios: { type: Sequelize.JSONB, allowNull: false },
        vigente: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        notas: { type: Sequelize.STRING(500), allowNull: true },
        creado_por: fk('usuarios'),
        ...fechas,
      });
      await queryInterface.addIndex('evaluacion_formato_versiones', ['tipo', 'version'], { unique: true, name: 'evaluacion_formato_tipo_version' });
    }

    if (!tablas.has('evaluacion_consecutivos')) {
      await queryInterface.createTable('evaluacion_consecutivos', {
        clave: { type: Sequelize.STRING(20), primaryKey: true },
        ultimo: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      });
    }

    if (!tablas.has('evaluaciones')) {
      await queryInterface.createTable('evaluaciones', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        consecutivo: { type: Sequelize.STRING(20), allowNull: false, unique: true },
        tipo: { type: Sequelize.STRING(2), allowNull: false },
        estado: { type: Sequelize.STRING(12), allowNull: false, defaultValue: 'BORRADOR' },
        origen: { type: Sequelize.STRING(20), allowNull: false, defaultValue: 'FORMULARIO' },
        formato_version_id: fk('evaluacion_formato_versiones', 'RESTRICT'),
        tercero_id: fk('terceros'),
        solicitud_id: fk('solicitudes'),
        // Copia de los datos del tercero al evaluar (el documento muestra lo que había ese día).
        contratista: { type: Sequelize.STRING(255), allowNull: false },
        nit: { type: Sequelize.STRING(30), allowNull: true },
        representante: { type: Sequelize.STRING(200), allowNull: true },
        direccion: { type: Sequelize.STRING(255), allowNull: true },
        celular: { type: Sequelize.STRING(60), allowNull: true },
        correo: { type: Sequelize.STRING(255), allowNull: true },
        especialidad_id: fk('especialidades'),
        area_id: fk('evaluacion_areas'),
        frente_id: fk('frentes'),
        frente_texto: { type: Sequelize.STRING(255), allowNull: true },
        etapa: { type: Sequelize.STRING(10), allowNull: true },
        codigo_obra: { type: Sequelize.STRING(20), allowNull: true },
        estado_obra: { type: Sequelize.STRING(12), allowNull: true },
        fecha: { type: Sequelize.DATEONLY, allowNull: false },
        evaluador_nombre: { type: Sequelize.STRING(160), allowNull: true },
        evaluador_cedula: { type: Sequelize.STRING(20), allowNull: true },
        respuestas: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
        puntaje: { type: Sequelize.DECIMAL(5, 1), allowNull: true },
        observaciones: { type: Sequelize.TEXT, allowNull: true },
        fortalezas: { type: Sequelize.TEXT, allowNull: true },
        oportunidades: { type: Sequelize.TEXT, allowNull: true },
        justificacion: { type: Sequelize.TEXT, allowNull: true },
        puntaje_archivo: { type: Sequelize.DECIMAL(6, 2), allowNull: true },
        origen_detalle: { type: Sequelize.STRING(255), allowNull: true },
        motivo_anulacion: { type: Sequelize.STRING(500), allowNull: true },
        finalizada_en: { type: Sequelize.DATE, allowNull: true },
        creado_por: fk('usuarios'),
        actualizado_por: fk('usuarios'),
        ...fechas,
      });
      for (const campos of [['tercero_id'], ['solicitud_id'], ['estado', 'tipo'], ['fecha']]) await queryInterface.addIndex('evaluaciones', campos);
    }

    if (!tablas.has('evaluacion_historial')) {
      await queryInterface.createTable('evaluacion_historial', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        evaluacion_id: { type: Sequelize.INTEGER, allowNull: false, references: { model: 'evaluaciones', key: 'id' }, onUpdate: 'CASCADE', onDelete: 'CASCADE' },
        usuario_id: fk('usuarios'),
        usuario_nombre: { type: Sequelize.STRING(160), allowNull: true },
        accion: { type: Sequelize.STRING(20), allowNull: false },
        detalle: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
        creado_en: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('NOW()') },
      });
      await queryInterface.addIndex('evaluacion_historial', ['evaluacion_id']);
    }

    // ── Datos iniciales (solo si la tabla está vacía) ──
    const vacia = async (tabla) => {
      const [[{ total }]] = await queryInterface.sequelize.query(`SELECT COUNT(*)::int AS total FROM ${tabla}`);
      return total === 0;
    };
    if (await vacia('evaluacion_areas')) {
      for (const nombre of areas) await queryInterface.sequelize.query('INSERT INTO evaluacion_areas (nombre) VALUES (:nombre)', { replacements: { nombre } });
    }
    // CAST explícito: un JSON.stringify sin él se guardaría como string JSON y no como objeto.
    if (await vacia('evaluacion_parametros')) {
      for (const [clave, valor] of Object.entries(PARAMETROS)) {
        await queryInterface.sequelize.query('INSERT INTO evaluacion_parametros (clave, valor) VALUES (:clave, CAST(:valor AS jsonb))', { replacements: { clave, valor: JSON.stringify(valor) } });
      }
    }
    if (await vacia('evaluacion_formato_versiones')) {
      for (const f of formatos) {
        await queryInterface.sequelize.query(
          `INSERT INTO evaluacion_formato_versiones (tipo, version, nombre, codigo, puntaje_minimo, criterios, vigente, notas)
           VALUES (:tipo, 1, :nombre, :codigo, :puntajeMinimo, CAST(:criterios AS jsonb), true, 'Versión inicial, tomada del prototipo.')`,
          { replacements: { tipo: f.tipo, nombre: f.nombre, codigo: f.codigo ?? null, puntajeMinimo: f.puntajeMinimo, criterios: JSON.stringify(f.criterios) } }
        );
      }
    }
  },

  async down(queryInterface) {
    for (const t of ['evaluacion_historial', 'evaluaciones', 'evaluacion_consecutivos', 'evaluacion_formato_versiones', 'evaluacion_parametros', 'evaluacion_areas']) {
      await queryInterface.dropTable(t);
    }
  },
};
