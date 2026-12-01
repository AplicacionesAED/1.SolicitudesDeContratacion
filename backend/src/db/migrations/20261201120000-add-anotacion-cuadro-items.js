'use strict';

// 2026-12-01 (pedido del usuario): en el detalle de la solicitud, quien tiene el paso actual puede dejar una anotación
// por ítem del cuadro comparativo, APARTE de las observaciones del solicitante (que no se tocan). Se guarda quién y cuándo.
// Idempotente: solo agrega las columnas que falten.
const TABLA = 'cuadro_comparativo_items';

module.exports = {
  async up(queryInterface, Sequelize) {
    const columnas = await queryInterface.describeTable(TABLA);
    if (!columnas.anotacion) await queryInterface.addColumn(TABLA, 'anotacion', { type: Sequelize.TEXT, allowNull: true });
    if (!columnas.anotacion_por) await queryInterface.addColumn(TABLA, 'anotacion_por', { type: Sequelize.STRING(150), allowNull: true });
    if (!columnas.anotacion_fecha) await queryInterface.addColumn(TABLA, 'anotacion_fecha', { type: Sequelize.DATE, allowNull: true });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn(TABLA, 'anotacion_fecha');
    await queryInterface.removeColumn(TABLA, 'anotacion_por');
    await queryInterface.removeColumn(TABLA, 'anotacion');
  },
};
