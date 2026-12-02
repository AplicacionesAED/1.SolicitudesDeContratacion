// Pruebas del consolidado de evaluaciones (traídas de la app Evaluaciones; el proveedor es el tercero y el contrato, la solicitud).
const test = require('node:test');
const assert = require('node:assert/strict');
const c = require('../src/utils/evaluacionConsolidado');
const { PARAMETROS_DEFECTO: params } = { PARAMETROS_DEFECTO: { bandas: { muyConfiable: 400, confiable: 321, aceptable: 251 }, alertaCritica: { umbral: 300, consecutivas: 2 }, vigenciaEi: { dias: 365, avisoDias: 60 }, tendencia: { umbral: 2 } } };

let id = 0;
const ev = (o) => ({ id: ++id, consecutivo: `X-${id}`, contratista: 'ACME SAS', nit: '900123456', terceroId: 1, ...o });

test('cuadro: una fila por contrato con la ultima EI/ES/EF y promedios de fila y compania', () => {
  const evs = [
    ev({ tipo: 'EI', fecha: '2026-01-10', puntaje: 400 }),
    ev({ tipo: 'ES', fecha: '2026-03-01', puntaje: 300, solicitudId: 7, solicitudConsecutivo: 'SOL-7' }),
    ev({ tipo: 'ES', fecha: '2026-04-01', puntaje: 350, solicitudId: 7, solicitudConsecutivo: 'SOL-7' }),
    ev({ tipo: 'EF', fecha: '2026-05-01', puntaje: 450, solicitudId: 7, solicitudConsecutivo: 'SOL-7' }),
  ];
  const cuadro = c.construirCuadro(evs, params, '2026-06-01');
  const fila = cuadro.find((f) => f.solicitudId === 7);
  assert.equal(fila.es.puntaje, 350);
  assert.equal(fila.ef.puntaje, 450);
  assert.equal(fila.ei, null);
  assert.equal(fila.eiEmpresa.puntaje, 400);
  assert.equal(fila.promedioFila, 400);
  assert.equal(fila.vencimientoEi.estado, 'VIGENTE');
  // Fila de la EI (sin contrato) promedia 400; la compania promedia (400 + 400) / 2.
  assert.equal(fila.promedioEmpresa, 400);
});

test('vencimiento de la EI: vigente, por vencer y vencida', () => {
  assert.equal(c.estadoVencimiento('2025-06-01', params, '2026-06-02').estado, 'VENCIDA');
  assert.equal(c.estadoVencimiento('2025-06-01', params, '2026-05-01').estado, 'POR_VENCER');
  assert.equal(c.estadoVencimiento('2026-01-01', params, '2026-02-01').estado, 'VIGENTE');
  assert.equal(c.estadoVencimiento(null, params, '2026-02-01').estado, 'SIN_EI');
});

test('alerta critica: solo con la racha ACTUAL bajo el umbral', () => {
  const evs = [ev({ tipo: 'ES', fecha: '2026-01-01', puntaje: 250 }), ev({ tipo: 'ES', fecha: '2026-02-01', puntaje: 280 })];
  assert.equal(c.alertasCriticas(evs, params)[0].racha, 2);
  const recupero = [...evs, ev({ tipo: 'ES', fecha: '2026-03-01', puntaje: 320 })];
  assert.equal(c.alertasCriticas(recupero, params).length, 0);
});

test('pendientes de EI: contratos vigentes sin EI o con EI vencida', () => {
  const contratos = [
    { id: 1, numero: 'A', estado: 'VIGENTE', terceroId: 1 },
    { id: 2, numero: 'B', estado: 'VIGENTE', terceroId: 2 },
    { id: 3, numero: 'C', estado: 'TERMINADO', terceroId: 3 },
  ];
  const evs = [ev({ tipo: 'EI', fecha: '2026-05-01', puntaje: 410, terceroId: 1 })];
  const p = c.pendientesEi(contratos, evs, params, '2026-06-01');
  assert.deepEqual(p.map((x) => x.numero), ['B']);
});

test('tendencia por compania entre los dos ultimos meses con evaluaciones', () => {
  const evs = [ev({ tipo: 'ES', fecha: '2026-01-05', puntaje: 300 }), ev({ tipo: 'ES', fecha: '2026-03-05', puntaje: 320 })];
  assert.deepEqual(c.tendencias(evs, params).get('T:1'), { actual: 320, anterior: 300, delta: 20, direccion: 'SUBE' });
});
