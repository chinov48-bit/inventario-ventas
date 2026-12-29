// Reglas del negocio. No toca la pantalla ni el guardado, así se puede probar aparte.
// El stock y las deudas nunca se guardan: siempre se calculan desde los registros.
(function (raiz) {
  const MEDIOS = ['Efectivo', 'Transferencia'];
  const CANALES = ['Casa', 'WhatsApp'];
  const porFecha = (a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
  const suma = (lista, f) => lista.reduce((t, x) => t + f(x), 0);

  // "$12.500" -> 12500. Vacío o sin números -> null.
  function leerMonto(texto) {
    const t = String(texto ?? '').split(',')[0].replace(/\D/g, '');
    return t ? Number(t) : null;
  }

  // Fecha local AAAA-MM-DD.
  function dia(fecha) {
    const f = new Date(fecha), dos = n => String(n).padStart(2, '0');
    return f.getFullYear() + '-' + dos(f.getMonth() + 1) + '-' + dos(f.getDate());
  }

  // Una fecha elegida a mano (AAAA-MM-DD) queda al mediodía local; sin elegir, es ahora.
  function momento(elegida, ahora = new Date()) {
    return (!elegida || elegida === dia(ahora) ? ahora : new Date(elegida + 'T12:00:00')).toISOString();
  }

  function calcular(estado, ahora = new Date()) {
    const productos = new Map(), clientes = new Map(), hoy = dia(ahora);
    for (const p of estado.productos) productos.set(p.id, { ...p, stock: 0, vendidos: 0 });
    for (const c of estado.clientes) clientes.set(c.id, { ...c, saldo: 0, cargos: [], abonos: [], atrasado: 0 });

    const vigentes = estado.ventas.filter(v => !v.anulada);
    for (const m of estado.movimientos) {
      const p = productos.get(m.productoId);
      if (p) p.stock += m.cantidad;
    }
    for (const i of vigentes.flatMap(v => v.items)) {
      const p = productos.get(i.productoId);
      if (p) { p.stock -= i.cantidad; p.vendidos += i.cantidad; }
    }

    for (const v of vigentes) {
      if (v.credito > 0) clientes.get(v.clienteId)?.cargos.push({ fecha: v.fecha, total: v.total, pagado: v.pagado, monto: v.credito, vence: v.vence, detalle: v.items.map(i => i.cantidad + ' ' + i.nombre).join(', ') });
    }
    for (const a of estado.abonos) if (!a.anulada) clientes.get(a.clienteId)?.abonos.push(a);
    for (const c of clientes.values()) {
      c.cargos.sort(porFecha);
      const abonado = suma(c.abonos, a => a.monto);
      c.saldo = suma(c.cargos, x => x.monto) - abonado;
      // Los abonos pagan primero la deuda más antigua.
      let queda = abonado;
      for (const x of c.cargos) {
        const usa = Math.min(queda, x.monto);
        queda -= usa;
        x.resta = x.monto - usa;
        x.atrasado = x.resta > 0 && !!x.vence && x.vence < hoy;
        if (x.atrasado) c.atrasado += x.resta;
      }
    }
    return { productos, clientes };
  }

  const totalDe = items => suma(items, i => i.cantidad * i.precio);

  // Devuelve { error } o { venta }.
  function crearVenta(b, datos) {
    if (!b.items.length) return { error: 'Agrega al menos un producto.' };
    if (b.items.length > 10) return { error: 'Máximo 10 productos distintos por venta. Regístrala en dos partes.' };
    for (const i of b.items) {
      if (!Number.isInteger(i.cantidad) || i.cantidad < 1) return { error: 'Revisa la cantidad de ' + i.nombre + '.' };
      if (i.precio == null) return { error: 'Falta el precio de ' + i.nombre + '.' };
    }
    const total = totalDe(b.items);
    let pagado = total;
    if (b.aCredito) {
      if (!b.clienteId) return { error: 'Elige quién queda debiendo.' };
      if (!b.vence) return { error: 'Elige la fecha límite de pago.' };
      if (b.vence < dia(datos.fecha)) return { error: 'La fecha límite es anterior a la venta.' };
      pagado = b.pagaAhora || 0;
      if (pagado >= total) return { error: 'Lo que paga ahora cubre todo el total. Cambia a “Paga todo”.' };
    }
    return {
      venta: {
        id: datos.id, fecha: datos.fecha, persona: datos.persona, canal: b.canal, clienteId: b.clienteId || null,
        // Se guarda el nombre, y el precio de ese momento: cambiar el producto después no altera la venta.
        items: b.items.map(i => ({ productoId: i.productoId, nombre: i.nombre, cantidad: i.cantidad, precio: i.precio })),
        total, pagado, credito: total - pagado, medio: pagado > 0 ? b.medio : null,
        vence: b.aCredito ? b.vence : null, anulada: null,
      },
    };
  }

  function crearAbono(clienteId, monto, calculo, datos) {
    const saldo = calculo.clientes.get(clienteId)?.saldo ?? 0;
    if (!monto) return { error: 'Escribe cuánto abona.' };
    if (monto > saldo) return { error: 'El abono supera la deuda.' };
    return { abono: { id: datos.id, clienteId, monto, medio: datos.medio, fecha: datos.fecha, persona: datos.persona, anulada: null } };
  }

  // desde: AAAA-MM-DD incluido, o null para todo.
  function resumir(estado, desde = null) {
    const dentro = x => !x.anulada && (!desde || dia(x.fecha) >= desde);
    const ventas = estado.ventas.filter(dentro), abonos = estado.abonos.filter(dentro);
    const porMedio = Object.fromEntries(MEDIOS.map(m => [m,
      suma(ventas.filter(v => v.medio === m), v => v.pagado) + suma(abonos.filter(a => a.medio === m), a => a.monto)]));
    return {
      cantidad: ventas.length,
      vendido: suma(ventas, v => v.total),
      aCredito: suma(ventas, v => v.credito),
      recibido: suma(ventas, v => v.pagado) + suma(abonos, a => a.monto),
      porMedio,
    };
  }

  // Revisa un respaldo campo por campo: un archivo dañado o alterado no debe entrar a la página.
  function esValido(e) {
    const texto = x => typeof x === 'string', quizas = f => x => x == null || f(x);
    const entero = x => Number.isSafeInteger(x), monto = x => entero(x) && x >= 0, si = x => typeof x === 'boolean';
    const fecha = x => texto(x) && !isNaN(Date.parse(x)), soloDia = x => texto(x) && /^\d{4}-\d\d-\d\d$/.test(x) && fecha(x);
    const cumple = (x, forma) => !!x && typeof x === 'object' && Object.entries(forma).every(([k, f]) => f(x[k]));
    const lista = (l, forma) => Array.isArray(l) && l.every(x => cumple(x, forma));
    const comun = { id: texto, fecha, persona: texto }, anulable = { anulada: quizas(fecha), anuladaPor: quizas(texto) };
    if (!cumple(e, { config: c => lista(c, { id: texto, personas: p => lista(p, { nombre: texto, admin: si }) }) && c.length === 1 && c[0].personas.some(p => p.admin) })) return false;
    if (!lista(e.productos, { id: texto, nombre: texto, categoria: quizas(texto), precio: monto })
      || !lista(e.clientes, { id: texto, nombre: texto, telefono: quizas(texto) })) return false;
    const productos = new Set(e.productos.map(p => p.id)), clientes = new Set(e.clientes.map(c => c.id));
    const producto = x => productos.has(x), cliente = x => clientes.has(x);
    const unicos = [e.config, e.productos, e.clientes, e.movimientos, e.ventas, e.abonos].every(l => Array.isArray(l) && new Set(l.map(x => x?.id)).size === l.length);
    return unicos && lista(e.movimientos, { ...comun, productoId: producto, cantidad: entero, motivo: texto })
      && lista(e.abonos, { ...comun, ...anulable, clienteId: cliente, monto, medio: x => MEDIOS.includes(x) })
      && lista(e.ventas, { ...comun, ...anulable, canal: x => CANALES.includes(x), clienteId: quizas(cliente), total: monto, pagado: monto, credito: monto, medio: quizas(x => MEDIOS.includes(x)), vence: quizas(soloDia),
        items: l => lista(l, { productoId: producto, nombre: texto, cantidad: x => entero(x) && x > 0, precio: monto }) && l.length > 0 })
      && e.ventas.every(v => v.total === totalDe(v.items) && v.credito === v.total - v.pagado && (!v.credito || v.clienteId));
  }

  // Celular chileno de 9 dígitos -> 569XXXXXXXX. Con código de país se deja igual.
  function telefonoWa(texto) {
    const n = String(texto || '').replace(/\D/g, '');
    return n.length === 9 && n[0] === '9' ? '56' + n : n.length >= 11 ? n : '';
  }

  const Negocio = { MEDIOS, CANALES, leerMonto, dia, momento, calcular, totalDe, crearVenta, crearAbono, resumir, esValido, telefonoWa };
  if (typeof module !== 'undefined' && module.exports) module.exports = Negocio;
  else raiz.Negocio = Negocio;
})(typeof window !== 'undefined' ? window : globalThis);
