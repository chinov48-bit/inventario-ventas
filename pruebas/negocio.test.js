// Correr con: node --test pruebas/*.test.js
const { test } = require('node:test');
const eq = require('node:assert').deepStrictEqual;
const N = require('../js/negocio.js');
const base = () => ({ config: [], productos: [{ id: 'p', nombre: 'Olla', precio: 1000 }], clientes: [{ id: 'c', nombre: 'X' }], movimientos: [], ventas: [], abonos: [] });
const mov = (cantidad, fecha) => ({ id: fecha, productoId: 'p', cantidad, fecha });
const F = d => `2026-01-${String(d).padStart(2, '0')}T15:00:00.000Z`;
const borrador = x => ({ items: [{ productoId: 'p', nombre: 'Olla', cantidad: 2, precio: 1000 }], canal: 'Casa', medio: 'Efectivo', ...x });
const vender = (e, x, d) => { const r = N.crearVenta(borrador(x), { id: 'v' + d, fecha: F(d), persona: 'A' }); if (r.venta) e.ventas.push(r.venta); return r; };

test('montos escritos de varias formas', () => {
  eq(['$12.500', '12500', '1.500,50', '', 'abc', '0'].map(N.leerMonto), [12500, 12500, 1500, null, null, 0]);
});
test('stock, ajustes y anulación', () => {
  const e = base(), stock = () => N.calcular(e).productos.get('p').stock;
  e.movimientos.push(mov(5, F(1)), mov(-1, F(2))); eq(stock(), 4);
  vender(e, {}, 3); eq([stock(), N.resumir(e).vendido], [2, 2000]);
  e.ventas[0].anulada = F(4); eq([stock(), N.resumir(e).vendido], [4, 0]);
});
test('crédito con pie, abonos a la deuda más antigua y atraso', () => {
  const e = base();
  vender(e, { aCredito: true, clienteId: 'c', pagaAhora: 500, vence: '2026-01-10' }, 1);
  vender(e, { aCredito: true, clienteId: 'c', vence: '2026-02-10' }, 2);
  const k = () => N.calcular(e, new Date('2026-01-20T15:00:00Z'));
  eq([k().clientes.get('c').saldo, k().clientes.get('c').atrasado], [3500, 1500]);
  e.abonos.push(N.crearAbono('c', 1600, k(), { id: 'a', fecha: F(3), medio: 'Efectivo' }).abono);
  const c = k().clientes.get('c'); eq([c.saldo, c.atrasado, c.cargos.map(x => x.resta)], [1900, 0, [0, 1900]]);
  eq(N.resumir(e).recibido, 2100); eq(N.crearAbono('c', 1901, k(), {}).error, 'El abono supera la deuda.');
});
test('ventas inválidas', () => {
  const e = base();
  eq(!!vender(e, { items: [] }, 1).error, true); eq(!!vender(e, { aCredito: true }, 1).error, true);
  eq(!!vender(e, { aCredito: true, clienteId: 'c', vence: '2026-02-01', pagaAhora: 2000 }, 1).error, true);
  eq(vender(e, { aCredito: true, clienteId: 'c' }, 1).error, 'Elige la fecha límite de pago.');
  eq(vender(e, { aCredito: true, clienteId: 'c', vence: '2025-12-31' }, 1).error, 'La fecha límite es anterior a la venta.'); eq(e.ventas.length, 0);
});
test('teléfonos', () => eq(['9 1234 5678', '+56 9 1234 5678', '1234'].map(N.telefonoWa), ['56912345678', '56912345678', '']));
test('respaldo dañado o alterado se rechaza', () => {
  globalThis.window = globalThis; globalThis.Negocio = N; require('../js/ejemplo.js');
  const cambiado = f => { const e = JSON.parse(JSON.stringify(datosDeEjemplo())); f(e); return N.esValido(e); };
  eq(cambiado(() => {}), true);
  eq(cambiado(e => { e.movimientos[0].cantidad = '<img src=x>'; }), false);
  eq(cambiado(e => { e.ventas[0].items[0].cantidad = '1'; }), false);
  eq(cambiado(e => { e.ventas[0].total = 1; }), false);
  eq(cambiado(e => { e.abonos[0].clienteId = 'nadie'; }), false);
  eq(cambiado(e => { e.config[0].personas[0].admin = false; }), false);
  eq(cambiado(e => { delete e.ventas; }), false);
  eq(cambiado(e => { e.productos[1].id = e.productos[0].id; }), false);
  eq([N.esValido(null), N.esValido({})], [false, false]);
});
