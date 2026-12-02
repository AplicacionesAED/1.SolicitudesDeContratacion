'use strict';

// 2026-12-02, unificación con Evaluaciones (fase 5): registro de las importaciones de evaluaciones (informe mensual, PDF y base
// histórica). Los archivos no se guardan; solo el resumen de lo que se creó. Idempotente.
module.exports = {
  async up(queryInterface, Sequelize) {
    const tablas = new Set((await queryInterface.showAllTables()).map((t) => (typeof t === 'string' ? t : t.tableName)));
    if (tablas.has('evaluacion_importaciones')) return;
    await queryInterface.createTable('evaluacion_importaciones', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      tipo: { type: Sequelize.STRING(30), allowNull: false },
      archivo: { type: Sequelize.STRING(255), allowNull: true },
      resumen: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
      usuario_id: { type: Sequelize.INTEGER, allowNull: true, references: { model: 'usuarios', key: 'id' }, onUpdate: 'CASCADE', onDelete: 'SET NULL' },
      creado_en: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('NOW()') },
      actualizado_en: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('NOW()') },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('evaluacion_importaciones');
  },
};
