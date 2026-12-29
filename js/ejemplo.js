// Datos inventados para probar. Ninguna persona ni deuda es real.
window.datosDeEjemplo = function () {
  const hace = (dias, hora = 12) => { const f = new Date(); f.setDate(f.getDate() - dias); f.setHours(hora, 15, 0, 0); return (f > new Date() ? new Date() : f).toISOString(); };
  const dia = dias => { const f = new Date(); f.setDate(f.getDate() - dias); return Negocio.dia(f); };
  const P = [
    ['p1', 'Set de ollas 5 piezas', 'Cocina', 32000, 4], ['p2', 'Sartén antiadherente 24 cm', 'Cocina', 9990, 8],
    ['p3', 'Parlante bluetooth', 'Tecnología', 15000, 5], ['p4', 'Audífonos inalámbricos', 'Tecnología', 12000, 7],
    ['p5', 'Frazada 2 plazas', 'Hogar', 14990, 6], ['p6', 'Toalla de baño', 'Hogar', 5000, 12],
    ['p7', 'Mochila escolar', 'Vestuario', 13000, 3], ['p8', 'Zapatillas talla 40', 'Vestuario', 25000, 1],
    ['p9', 'Juego de herramientas', 'Herramientas', 22000, 2],
  ];
  const venta = (id, dias, hora, clienteId, canal, items, pagado, medio, vence) => {
    const lineas = items.map(([pid, cantidad]) => { const p = P.find(x => x[0] === pid); return { productoId: pid, nombre: p[1], cantidad, precio: p[3] }; });
    const total = Negocio.totalDe(lineas), paga = pagado ?? total;
    return { id, fecha: hace(dias, hora), persona: dias % 2 ? 'Persona 2' : 'Persona 1', canal, clienteId, items: lineas, total, pagado: paga, credito: total - paga, medio: paga ? medio : null, vence: vence ?? null, anulada: null };
  };
  return {
    config: [{ id: 'config', personas: [{ nombre: 'Persona 1', admin: true }, { nombre: 'Persona 2', admin: false }], ejemplo: true }],
    productos: P.map(([id, nombre, categoria, precio]) => ({ id, nombre, categoria, precio, archivado: false })),
    movimientos: P.map(([id, , , , cantidad], n) => ({ id: 'm' + n, productoId: id, cantidad, motivo: 'Compra', fecha: hace(40), persona: 'Persona 1' })),
    clientes: [
      { id: 'c1', nombre: 'Clienta Ejemplo Uno', telefono: '', nota: '' },
      { id: 'c2', nombre: 'Cliente Ejemplo Dos', telefono: '', nota: '' },
      { id: 'c3', nombre: 'Clienta Ejemplo Tres', telefono: '', nota: '' },
    ],
    ventas: [
      venta('v1', 35, 11, 'c1', 'WhatsApp', [['p1', 1]], 10000, 'Efectivo', dia(5)),
      venta('v2', 12, 16, 'c2', 'Casa', [['p5', 1], ['p6', 2]], 0, null, dia(-10)),
      venta('v3', 4, 10, null, 'Casa', [['p2', 2]], null, 'Efectivo'),
      venta('v4', 2, 18, 'c3', 'WhatsApp', [['p3', 1]], 5000, 'Transferencia', dia(-20)),
      venta('v5', 0, 9, null, 'Casa', [['p6', 1], ['p2', 1]], null, 'Efectivo'),
      venta('v6', 0, 10, 'c2', 'WhatsApp', [['p4', 1]], 5000, 'Transferencia', dia(-30)),
    ],
    abonos: [
      { id: 'a1', clienteId: 'c1', monto: 12000, medio: 'Efectivo', fecha: hace(15), persona: 'Persona 1', anulada: null },
      { id: 'a2', clienteId: 'c3', monto: 3000, medio: 'Transferencia', fecha: hace(1), persona: 'Persona 2', anulada: null },
    ],
  };
};
