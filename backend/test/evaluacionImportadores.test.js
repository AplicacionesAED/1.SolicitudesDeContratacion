// Pruebas de los importadores de evaluaciones (traídas de la app Evaluaciones; sin las de contratos y proveedores, que no se trajeron).
const test = require('node:test');
const assert = require('node:assert/strict');
const imp = require('../src/utils/evaluacionImportadores');

test('informe mensual: frente, etapa, puntaje y comparacion con la columna K', () => {
  const filas = [
    ['', 'OBRA/ETAPA', 'BAIA KRISTAL - ETAPA 3'],
    ['', 'FECHA', '15/03/2026'],
    ['', 'MES DEL INFORME', 'MARZO'],
    ['CAPITULO', 'CONTRATISTA', 'CAL', 'CRON', 'SST', 'AMB', 'CAP', 'DOC', 'ACTIVO', 'INACTIVO', '', 'JUSTIFICACION'],
    [],
    ['MAMPOSTERIA', 'ACME SAS', 5, 5, 5, 5, 5, 5, 'X', '', 500, ''],
    ['PINTURA', 'BETA LTDA', 3, '', 3, 3, 3, 3, '', 'x', 280, 'Retrasos'],
  ];
  const [hoja] = imp.analizarLibroMensual([{ nombre: 'BK E3', filas }]);
  assert.equal(hoja.frenteTexto, 'BAIA KRISTAL');
  assert.equal(hoja.etapa, 'E3');
  assert.equal(hoja.fecha, '2026-03-15');
  assert.equal(hoja.columnaTotal, imp.COLUMNA_K);
  assert.equal(hoja.evaluaciones[0].puntaje, 500);
  assert.equal(hoja.evaluaciones[0].diferencia, 0);
  // Celda vacia = no aplica: 3/5 en los demas da 300, y el archivo dice 280 -> diferencia 20.
  assert.equal(hoja.evaluaciones[1].puntaje, 300);
  assert.equal(hoja.evaluaciones[1].diferencia, 20);
  assert.equal(hoja.evaluaciones[1].estadoObra, 'INACTIVO');
});

test('PDF: tipo, NIT, razon social, frente, etapa, puntaje y fecha', () => {
  const texto = 'EVALUACIÓN DE SEGUIMIENTO RAZÓN SOCIAL CONSTRUCTORA ABC S.A.S REPRESENTANTE JUAN NIT 900.123.456-7 ESPECIALIDAD A EVALUAR 1. MAMPOSTERIA Y PAÑETE CELULAR 300 FRENTE TORRE 1 ETAPA 2 TOTAL 100% 412.5 FECHA DE EVALUACIÓN 05/04/2026';
  const r = imp.analizarTextoPdf(texto, 'eval.pdf');
  assert.equal(r.tipo, 'ES');
  assert.equal(r.nit, '900123456');
  assert.equal(r.contratista, 'CONSTRUCTORA ABC S.A.S');
  assert.equal(r.especialidadTexto, '1. MAMPOSTERIA Y PAÑETE');
  assert.equal(r.frenteTexto, 'TORRE 1');
  assert.equal(r.etapa, 'E2');
  assert.equal(r.puntaje, 412.5);
  assert.equal(r.fecha, '2026-04-05');
});

test('base historica con las columnas del export', () => {
  const filas = [
    ['ESPECIALIDADES', 'CONTRATISTA', 'NIT', 'ETAPA', 'FRENTE ', 'CODIGO DE OBRA', 'PUNTAJE E.I', 'FECHA  E.I', 'PUNTAJE E.S', 'ESTADO CONTRATISTA', 'PUNTAJE E.F'],
    ['PINTURA', 'ACME', '900123456', '3', 'Urbanismo', 'be3-002', 410, new Date(2026, 0, 20), 380.5, 'Activo', null],
  ];
  const r = imp.analizarHistorico(filas);
  assert.equal(r.filas.length, 1);
  assert.equal(r.filas[0].etapa, 'E3');
  assert.equal(r.filas[0].codigoObra, 'BE3-002');
  assert.equal(r.filas[0].fechaEi, '2026-01-20');
  assert.equal(r.filas[0].es, 380.5);
  assert.equal(r.filas[0].estadoObra, 'ACTIVO');
});

test('base historica: la columna SOLICITUD (export de Contratacion) se lee como el contrato', () => {
  const filas = [
    ['CONTRATISTA', 'NIT', 'PUNTAJE E.S', 'SOLICITUD'],
    ['ACME', '900123456', 400, 'SOL-D-CON-BK-KALIZA4-001'],
  ];
  assert.equal(imp.analizarHistorico(filas).filas[0].contrato, 'SOL-D-CON-BK-KALIZA4-001');
});

test('sugerencia de frente con los frentes de Contratacion', () => {
  const { sugerirFrente } = require('../src/utils/evaluacionSugerencias');
  const frentes = [
    { id: 1, codigo: 'BE3-111', nombre: 'KALIZA 1', etapa: null, proyecto: 'Baia Kristal' },
    { id: 2, codigo: null, nombre: 'KALIZA 2', etapa: null, proyecto: 'Baia Kristal' },
    { id: 3, codigo: null, nombre: 'LIVA', etapa: 1, proyecto: 'Oliv' },
  ];
  assert.equal(sugerirFrente('BAIA KRISTAL - KALIZA 2', frentes).frente.id, 2);
  assert.equal(sugerirFrente('OBRA BE3-111', frentes).frente.id, 1);
  assert.equal(sugerirFrente('OLIV ETAPA 1', frentes).frente.id, 3);
  assert.equal(sugerirFrente('BAIA KRISTAL', frentes), null);
});
