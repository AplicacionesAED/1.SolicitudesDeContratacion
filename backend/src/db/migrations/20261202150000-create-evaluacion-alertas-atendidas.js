'use strict';

// 2026-12-02, revisión de OpenProject (HU-31: el cuadro de alertas distingue el "estado de atención"): marca de "atendida" para las
// alertas del tablero (desempeño crítico y EI vencida o por vencer). La `clave` incluye la fecha que originó la alerta, así que si
// la situación cambia (otra evaluación crítica, otra fecha de vencimiento) la alerta vuelve a salir como pendiente. Idempotente.
module.exports = {
  async up(queryInterface, Sequelize) {
    const tablas = new Set((await queryInterface.showAllTables()).map((t) => (typeof t === 'string' ? t : t.tableName)));
    if (tablas.has('evaluacion_alertas_atendidas')) return;
    await queryInterface.createTable('evaluacion_alertas_atendidas', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      clave: { type: Sequelize.STRING(160), allowNull: false, unique: true },
      usuario_id: { type: Sequelize.INTEGER, allowNull: true, references: { model: 'usuarios', key: 'id' }, onUpdate: 'CASCADE', onDelete: 'SET NULL' },
      usuario_nombre: { type: Sequelize.STRING(160), allowNull: true },
      creado_en: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('NOW()') },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('evaluacion_alertas_atendidas');
  },
};
