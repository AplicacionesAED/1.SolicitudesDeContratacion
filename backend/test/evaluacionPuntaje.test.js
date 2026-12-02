// Pruebas del puntaje de evaluaciones de contratistas (traídas de la app Evaluaciones, unificación 2026-12-02).
const test = require('node:test');
const assert = require('node:assert/strict');
const { calcularPuntaje, bandaDe, valorValido, NA } = require('../src/utils/evaluacionPuntaje');
const formatos = require('../src/db/datos/evaluacion-formatos.json');

const fmt = (tipo) => formatos.find((f) => f.tipo === tipo);
const todos = (f, v) => Object.fromEntries(f.criterios.map((c) => [c.id, v]));

test('EI: todo en 5 da 500 y todo en 0 da 0 (el 0 es una respuesta valida)', () => {
  const ei = fmt('EI');
  assert.equal(calcularPuntaje(ei.criterios, todos(ei, 5)).total, 500);
  const cero = calcularPuntaje(ei.criterios, todos(ei, 0));
  assert.equal(cero.total, 0);
  assert.deepEqual(cero.faltantes, []);
});

test('EI: coincide con el prototipo (suma de valor * peso%)', () => {
  const ei = fmt('EI');
  const r = { c1: 4, c2: 3, c3: 5, c4: 2, c5: 5, c6: 1, c7: 5 };
  const esperado = 4 * 45 + 3 * 36 + 5 * 8 + 2 * 2.5 + 5 * 2.5 + 1 * 5 + 5 * 1;
  assert.equal(calcularPuntaje(ei.criterios, r).total, Math.round(esperado * 10) / 10);
});

test('N/A reparte el peso del criterio entre los demas', () => {
  const es = fmt('ES');
  const r = { ...todos(es, 5), c1: NA };
  assert.equal(calcularPuntaje(es.criterios, r).total, 500);
  const r2 = { ...todos(es, 3), c2: NA };
  assert.equal(calcularPuntaje(es.criterios, r2).total, 300);
});

test('EF mezcla escala de frecuencia (max 4) y rubrica (max 5)', () => {
  const ef = fmt('EF');
  const r = Object.fromEntries(ef.criterios.map((c) => [c.id, c.escala === 'frecuencia' ? 4 : 5]));
  assert.equal(calcularPuntaje(ef.criterios, r).total, 500);
  const mitad = Object.fromEntries(ef.criterios.map((c) => [c.id, c.escala === 'frecuencia' ? 2 : 2.5]));
  // 2.5 no es un nivel valido, pero el calculo es lineal: sirve para comprobar la normalizacion por maximo.
  assert.equal(calcularPuntaje(ef.criterios, mitad).total, 250);
});

test('faltantes y criterios no aplicables', () => {
  const es = fmt('ES');
  const r = calcularPuntaje(es.criterios, { c1: 5 });
  assert.equal(r.faltantes.length, 6);
  assert.equal(calcularPuntaje(es.criterios, todos(es, NA)).sinCriteriosAplicables, true);
});

test('valores validos por escala', () => {
  const es = fmt('ES');
  const ef = fmt('EF');
  assert.equal(valorValido(es.criterios[0], 0), false);
  assert.equal(valorValido(es.criterios[0], 5), true);
  assert.equal(valorValido(ef.criterios[0], 5), false);
  assert.equal(valorValido(ef.criterios[0], NA), true);
  assert.equal(valorValido(fmt('EI').criterios[0], 0), true);
});

test('bandas del semaforo', () => {
  assert.equal(bandaDe(400).clave, 'MUY_CONFIABLE');
  assert.equal(bandaDe(399.9).clave, 'CONFIABLE');
  assert.equal(bandaDe(321).clave, 'CONFIABLE');
  assert.equal(bandaDe(320.9).clave, 'ACEPTABLE');
  assert.equal(bandaDe(251).clave, 'ACEPTABLE');
  assert.equal(bandaDe(250.9).clave, 'CRITICO');
  assert.equal(bandaDe(null), null);
});
