// Arma el libro de Excel. La biblioteca (vendor/exceljs) se carga solo al pedir la descarga.
(function () {
  let carga;
  const biblioteca = () => window.ExcelJS ? Promise.resolve(window.ExcelJS) : carga ||= new Promise((ok, mal) => {
    const s = document.createElement('script');
    s.src = 'vendor/exceljs.min.js';
    s.onload = () => ok(window.ExcelJS);
    s.onerror = () => { carga = null; s.remove(); mal(new Error('No se pudo cargar el generador de Excel.')); };
    document.head.append(s);
  });
  // Excel no guarda zona horaria: se escribe la hora local tal como se ve en pantalla.
  const f = iso => { const d = new Date(iso); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes())); };
  const fDia = t => (t ? new Date(t + 'T00:00:00Z') : null);
  const PESOS = '"$"#,##0;[Red]-"$"#,##0', FECHA = 'dd-mm-yyyy hh:mm', DIA = 'dd-mm-yyyy';

  // columnas: [título, ancho, formato, sumar]
  function hoja(libro, nombre, columnas, filas) {
    const h = libro.addWorksheet(nombre, { views: [{ state: 'frozen', ySplit: 1 }] });
    h.columns = columnas.map(([header, width, numFmt]) => ({ header, width, style: numFmt ? { numFmt } : {} }));
    filas.forEach(x => h.addRow(x));
    const enc = h.getRow(1);
    enc.height = 22;
    enc.eachCell(c => {
      c.font = { bold: true }; c.numFmt = 'General';
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCE7FF' } };
      c.alignment = { vertical: 'middle' };
    });
    if (filas.length) {
      h.autoFilter = { from: { row: 1, column: 1 }, to: { row: filas.length + 1, column: columnas.length } };
      if (columnas.some(c => c[3])) {
        const t = h.addRow([]);
        t.getCell(1).value = 'Total';
        columnas.forEach((c, n) => {
          if (!c[3]) return;
          const L = h.getColumn(n + 1).letter;
          t.getCell(n + 1).value = { formula: `SUBTOTAL(109,${L}2:${L}${filas.length + 1})`, result: filas.reduce((s, x) => s + (Number(x[n]) || 0), 0) };
        });
        t.font = { bold: true };
        t.eachCell(c => { c.border = { top: { style: 'thin' } }; });
      }
    }
    return h;
  }

  window.crearExcel = async function (estado) {
    const ExcelJS = await biblioteca(), libro = new ExcelJS.Workbook();
    const { productos, clientes } = Negocio.calcular(estado);
    const cli = id => clientes.get(id)?.nombre ?? '', prod = id => productos.get(id)?.nombre ?? '';
    const fechaDesc = (a, b) => (a.fecha < b.fecha ? 1 : -1);

    const r = libro.addWorksheet('Resumen'), hoy = new Date();
    r.columns = [{ width: 34 }, { width: 18 }, { width: 18 }];
    const mes = Negocio.resumir(estado, Negocio.dia(new Date(hoy.getFullYear(), hoy.getMonth(), 1))), todo = Negocio.resumir(estado);
    r.addRow(['Inventario y ventas']).font = { bold: true, size: 16 };
    r.addRow(['Generado', f(hoy.toISOString())]).getCell(2).numFmt = FECHA;
    r.addRow([]);
    const e = r.addRow(['', 'Este mes', 'Todo']);
    e.eachCell({ includeEmpty: true }, c => { c.font = { bold: true }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCE7FF' } }; });
    r.addRow(['Número de ventas', mes.cantidad, todo.cantidad]);
    [['Vendido', 'vendido'], ['Vendido a crédito', 'aCredito'], ['Dinero recibido (ventas y abonos)', 'recibido']]
      .forEach(([t, k]) => { r.addRow([t, mes[k], todo[k]]).numFmt = PESOS; });
    Negocio.MEDIOS.forEach(m => { r.addRow(['Recibido en ' + m.toLowerCase(), mes.porMedio[m], todo.porMedio[m]]).numFmt = PESOS; });
    r.addRow([]);
    r.addRow(['Deuda total por cobrar', [...clientes.values()].reduce((s, c) => s + Math.max(0, c.saldo), 0)]).numFmt = PESOS;
    if (estado.config[0]?.ejemplo) r.addRow(['Contiene datos de ejemplo inventados.']).font = { italic: true };

    hoja(libro, 'Productos', [['Producto', 32], ['Categoría', 16], ['Stock', 9], ['Precio', 13, PESOS], ['Valor del stock a precio de venta', 31, PESOS, 1], ['Vendidos', 11], ['Estado', 12]],
      [...productos.values()].map(p => [p.nombre, p.categoria, p.stock, p.precio, p.precio * Math.max(0, p.stock), p.vendidos, p.archivado ? 'Archivado' : 'Activo']));
    // Una fila por producto vendido.
    hoja(libro, 'Ventas', [['Fecha', 17, FECHA], ['Producto', 32], ['Cantidad', 10], ['Precio', 13, PESOS], ['Subtotal', 13, PESOS, 1], ['Cliente', 24], ['Canal', 12], ['Forma', 12], ['Atendió', 14]],
      estado.ventas.filter(v => !v.anulada).sort(fechaDesc).flatMap(v => v.items.map(i => [f(v.fecha), i.nombre, i.cantidad, i.precio, i.cantidad * i.precio, cli(v.clienteId), v.canal, v.credito > 0 ? 'Crédito' : 'Pagada', v.persona])));
    hoja(libro, 'Deudas', [['Cliente', 26], ['Teléfono', 16], ['Debe', 14, PESOS, 1], ['Atrasado', 14, PESOS, 1]],
      [...clientes.values()].filter(c => c.saldo !== 0).sort((a, b) => b.saldo - a.saldo).map(c => [c.nombre, c.telefono, c.saldo, c.atrasado]));
    hoja(libro, 'Detalle crédito', [['Cliente', 26], ['Fecha', 17, FECHA], ['Detalle', 40], ['Monto', 13, PESOS, 1], ['Falta pagar', 13, PESOS, 1], ['Fecha límite', 16, DIA]],
      [...clientes.values()].flatMap(c => c.cargos.map(x => [c.nombre, f(x.fecha), x.detalle, x.monto, x.resta, fDia(x.vence)])));
    hoja(libro, 'Abonos', [['Fecha', 17, FECHA], ['Cliente', 26], ['Monto', 13, PESOS, 1], ['Medio', 15], ['Recibió', 14]],
      estado.abonos.filter(a => !a.anulada).sort(fechaDesc).map(a => [f(a.fecha), cli(a.clienteId), a.monto, a.medio, a.persona]));
    hoja(libro, 'Movimientos de stock', [['Fecha', 17, FECHA], ['Producto', 32], ['Cantidad', 10], ['Motivo', 18], ['Anotó', 14]],
      [...estado.movimientos].sort(fechaDesc).map(m => [f(m.fecha), prod(m.productoId), m.cantidad, m.motivo, m.persona]));
    hoja(libro, 'Anuladas', [['Anulada', 17, FECHA], ['Tipo', 10], ['Fecha original', 17, FECHA], ['Detalle', 40], ['Cliente', 26], ['Monto', 13, PESOS]],
      [...estado.ventas.filter(v => v.anulada).map(v => [f(v.anulada), 'Venta', f(v.fecha), v.items.map(i => i.cantidad + ' ' + i.nombre).join(', '), cli(v.clienteId), v.total]),
       ...estado.abonos.filter(a => a.anulada).map(a => [f(a.anulada), 'Abono', f(a.fecha), a.medio, cli(a.clienteId), a.monto])]);
    return new Blob([await libro.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  };
})();
