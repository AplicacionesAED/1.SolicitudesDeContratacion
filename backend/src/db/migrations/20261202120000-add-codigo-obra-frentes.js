'use strict';

// 2026-12-02, unificación con Evaluaciones de Contratistas (fase 1): cada frente puede tener su CÓDIGO DE OBRA del SGC
// (`BE3-111`: letra del proyecto, E + etapa, guion, número de 3 dígitos), que las evaluaciones usan para agrupar por frente.
// El catálogo viene del prototipo de Evaluaciones (`src/db/datos/codigos-obra.json`, 202 frentes).
// Llenado automático SOLO cuando no hay duda: mismo proyecto y mismo nombre (sin mayúsculas ni tildes) y, si el frente
// tiene etapa, la misma etapa; un solo candidato y código libre. Lo demás queda vacío y se completa en Configuración.
// Idempotente: agrega la columna si falta y solo toca frentes sin código.
const catalogo = require('../datos/codigos-obra.json');

const normal = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

module.exports = {
  async up(queryInterface, Sequelize) {
    const columnas = await queryInterface.describeTable('frentes');
    if (!columnas.codigo) {
      await queryInterface.addColumn('frentes', 'codigo', { type: Sequelize.STRING(20), allowNull: true });
      await queryInterface.addIndex('frentes', ['codigo'], { unique: true, name: 'frentes_codigo_unico' });
    }

    const [frentes] = await queryInterface.sequelize.query(
      'SELECT f.id, f.nombre, f.etapa, f.codigo, p.nombre AS proyecto FROM frentes f JOIN proyectos p ON p.id = f.proyecto_id'
    );
    const usados = new Set(frentes.map((f) => f.codigo).filter(Boolean));
    for (const f of frentes.filter((x) => !x.codigo)) {
      const candidatos = catalogo.filter(
        (c) => normal(c.proyecto) === normal(f.proyecto) && normal(c.nombre) === normal(f.nombre) && (f.etapa == null || c.etapa === `E${f.etapa}`)
      );
      if (candidatos.length !== 1 || usados.has(candidatos[0].codigo)) continue;
      usados.add(candidatos[0].codigo);
      await queryInterface.sequelize.query('UPDATE frentes SET codigo = :codigo WHERE id = :id AND codigo IS NULL', {
        replacements: { codigo: candidatos[0].codigo, id: f.id },
      });
    }
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('frentes', 'frentes_codigo_unico');
    await queryInterface.removeColumn('frentes', 'codigo');
  },
};
