// Pantalla: dibuja los datos y atiende los botones.
{
const N = Negocio, $ = id => document.getElementById(id);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plata = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('es-CL', { useGrouping: 'always' });
const fechaCorta = f => new Date(f).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
const fechaHora = f => fechaCorta(f) + ', ' + new Date(f).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
const diaCorto = d => fechaCorta(d + 'T12:00:00');
const nuevoId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
const normal = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const recordar = (k, v) => { try { v === undefined ? 0 : localStorage.setItem('inventario.' + k, v); return localStorage.getItem('inventario.' + k); } catch { return null; } };

const ventaVacia = () => ({ items: [], canal: 'Casa', aCredito: false, clienteId: '', pagaAhora: null, medio: 'Efectivo', vence: '', fecha: '' });
let estado, calculo, persona, limite = 50, borrador = ventaVacia();
try { borrador = { ...borrador, ...JSON.parse(recordar('borrador') || '{}') }; } catch {}

const config = () => estado.config[0];
const esAdmin = () => Datos.enLinea ? Datos.sesion.admin : !!config().personas.find(p => p.nombre === persona)?.admin;
const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es');
const guardarBorrador = () => recordar('borrador', JSON.stringify(borrador));

// ---------- Guardado ----------
// Llegó un cambio de otra persona u otra pestaña: si aquí se está escribiendo una venta, no se interrumpe.
let porDibujar = false;
const escribiendo = () => $('caja').contains(document.activeElement) && document.activeElement.matches('input,select');
async function cambioAjeno() {
  if (!escribiendo()) return refrescar();
  porDibujar = true;
  estado = await Datos.cargar();
  calculo = N.calcular(estado);
  if (seccion() === 'vender') verTarjetas();
}
async function refrescar() {
  porDibujar = false;
  estado = await Datos.cargar();
  calculo = N.calcular(estado);
  const nombres = config().personas.map(p => p.nombre);
  persona = Datos.enLinea ? Datos.sesion.nombre : [persona, recordar('persona')].find(x => nombres.includes(x)) || nombres[0];
  borrador.items = borrador.items.filter(i => calculo.productos.has(i.productoId));
  if (!calculo.clientes.has(borrador.clienteId)) borrador.clienteId = '';
  dibujar();
}
async function guardar(...pares) {
  try { await Datos.guardar(pares); }
  catch (e) { console.error(e); avisar(Datos.enLinea ? EnLinea.mensaje(e) : 'No se pudo guardar. Puede que este navegador esté sin espacio.'); await refrescar(); return false; }
  await refrescar();
  return true;
}

// ---------- Avisos y ventanas ----------
let reloj;
function avisar(texto, extra = '') {
  $('nota').innerHTML = '<span>' + esc(texto) + '</span>' + extra;
  $('nota').hidden = false;
  clearTimeout(reloj);
  reloj = setTimeout(() => { $('nota').hidden = true; }, extra ? 12000 : 5000);
}
// alAceptar recibe los campos; si devuelve un texto, se muestra como error y la ventana sigue abierta.
let alAceptar = null;
function ventana(titulo, cuerpo, boton, f) {
  alAceptar = f;
  $('dlg-f').innerHTML = `<h3 id="dlg-t">${esc(titulo)}</h3>${cuerpo}<p class="error" id="dlg-e" role="alert"></p><div class="pie"><button type="button" data-a="cerrar">${boton ? 'Cancelar' : 'Cerrar'}</button>${boton ? `<button class="principal">${esc(boton)}</button>` : ''}</div>`;
  if (!$('dlg').open) $('dlg').showModal();
}
let ocupado = false;
$('dlg-f').addEventListener('submit', async e => {
  e.preventDefault();
  if (ocupado || !alAceptar) return;
  ocupado = true;
  try {
    const error = await alAceptar(Object.fromEntries(new FormData(e.target)));
    if (error) $('dlg-e').textContent = error; else $('dlg').close();
  } finally { ocupado = false; }
});
const campo = (rotulo, nombre, valor = '', atributos = '') => `<label class="campo">${rotulo}<input name="${nombre}" id="d-${nombre}" value="${esc(valor)}" ${atributos}></label>`;
const NUM = 'inputmode="numeric" data-plata';
const opciones = (nombre, lista, elegida, prefijo) => lista.map((x, n) => `<label><input type="radio" name="${nombre}" id="${prefijo}-${n}" value="${esc(x)}" ${x === elegida ? 'checked' : ''}><span>${esc(x)}</span></label>`).join('');

// ---------- Dibujo ----------
const secciones = ['vender', 'productos', 'creditos', 'ventas', 'datos'];
function seccion() {
  const s = location.hash.slice(1);
  return secciones.includes(s) && (s !== 'datos' || esAdmin()) ? s : 'vender';
}
function dibujar() {
  const s = seccion(), admin = esAdmin();
  secciones.forEach(x => { $('s-' + x).hidden = x !== s; });
  document.querySelectorAll('#nav a').forEach(a => { a.hash === '#' + s ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  document.querySelectorAll('[data-admin]').forEach(x => { x.hidden = !admin; });
  $('cuenta').hidden = !Datos.enLinea;
  $('atiende').hidden = !!Datos.enLinea;
  if (Datos.enLinea) $('cuenta-nombre').textContent = (admin ? 'Administra: ' : 'Vende: ') + persona;
  document.querySelectorAll('[data-local]').forEach(x => { x.hidden = !!Datos.enLinea; });
  document.querySelectorAll('[data-enlinea]').forEach(x => { x.hidden = !Datos.enLinea; });
  $('persona').innerHTML = config().personas.map(p => `<option value="${esc(p.nombre)}" ${p.nombre === persona ? 'selected' : ''}>${p.admin ? 'Administra' : 'Vende'}: ${esc(p.nombre)}</option>`).join('');
  verAvisos();
  ({ vender: verVender, productos: verProductos, creditos: verCreditos, ventas: verVentas, datos: verDatos })[s]();
}
function verAvisos() {
  if (Datos.enLinea) {
    const { conectado, pendientes: n } = Datos.estado;
    $('avisos').innerHTML = conectado && !n ? '' : `<p>${conectado ? 'Enviando' : 'Sin conexión. Puedes seguir anotando'}${n ? `${conectado ? ' ' : ': '}${n} ${n === 1 ? 'cambio' : 'cambios'}${conectado ? '…' : ' por enviar al volver internet'}` : ''}.</p>`.replace('….', '…');
    return;
  }
  const admin = esAdmin();
  $('avisos').innerHTML = (config().ejemplo ? `<p>Prueba con datos inventados. Se guarda solo en este navegador.${admin ? ' <button type="button" class="texto" data-a="vaciar">Empezar en blanco</button>' : ''}</p>` : '')
    + (Datos.persiste ? (config().ejemplo ? '' : '<p>Versión de prueba: se guarda solo en este navegador.</p>') : '<p class="alerta">Este navegador no permite guardar. Todo se perderá al cerrar la página.</p>');
}

const POCO = 2; // desde esta cantidad hacia abajo se destaca que queda poco
const verStock = (n, clase = '') => `<span class="stock ${clase} ${n <= 0 ? 'no' : n <= POCO ? 'poco' : ''}"><strong>${n}</strong>${n < 0 ? 'hay que contar' : n === 0 ? 'sin stock' : n <= POCO ? (n === 1 ? 'queda' : 'quedan') : 'en stock'}</span>`;
function verTarjetas() {
  const q = normal($('buscar').value.trim());
  const lista = [...calculo.productos.values()].filter(p => !p.archivado && (q || p.stock > 0) && normal(p.nombre + ' ' + p.categoria).includes(q)).sort(porNombre);
  $('tarjetas').innerHTML = lista.map(p => `<button type="button" class="tarjeta" data-a="agregar" data-id="${esc(p.id)}"><span class="n">${esc(p.nombre)}</span><b>${plata(p.precio)}</b>${verStock(p.stock, 's')}</button>`).join('');
  if (!lista.length) $('tarjetas').outerHTML = `<div id="tarjetas" class="tarjetas"><p class="vacio" style="grid-column:1/-1">${q ? 'No hay productos con ese nombre.' : 'No hay productos con stock.'}${esAdmin() ? '<br><button type="button" data-a="producto">Agregar producto</button>' : ''}</p></div>`;
}
function verLineas() {
  $('lineas').innerHTML = borrador.items.map((i, n) => {
    const stock = calculo.productos.get(i.productoId).stock;
    return `<div class="linea"><span>${esc(i.nombre)}</span><button type="button" class="texto" data-a="quitar" data-n="${n}" aria-label="Quitar ${esc(i.nombre)}">Quitar</button>
    <div class="f"><button type="button" data-a="menos" data-n="${n}" aria-label="Uno menos">−</button><output>${i.cantidad}</output><button type="button" data-a="mas" data-n="${n}" aria-label="Uno más">+</button><input id="precio-${n}" data-precio="${n}" data-plata inputmode="numeric" aria-label="Precio de ${esc(i.nombre)}" value="${i.precio == null ? '' : plata(i.precio)}"><b id="sub-${n}"></b></div>
    ${i.cantidad > stock ? `<p class="alerta" style="grid-column:1/-1">El stock anotado es ${stock}. Se puede vender igual, y quedará en ${stock - i.cantidad}.</p>` : ''}</div>`;
  }).join('') || '<p class="vacio">Toca un producto para agregarlo.</p>';
  $('detalle').hidden = !borrador.items.length;
  verTotales();
}
// Solo cambia textos: se llama mientras se escribe y no puede quitar el foco.
function verTotales() {
  const total = N.totalDe(borrador.items);
  borrador.items.forEach((i, n) => { $('sub-' + n).textContent = plata(i.cantidad * i.precio); });
  $('total').textContent = plata(total);
  const queda = total - (borrador.pagaAhora || 0);
  $('queda').textContent = borrador.aCredito && queda > 0 ? 'Queda debiendo ' + plata(queda) : '';
  $('solo-credito').hidden = !borrador.aCredito;
  $('zona-medio').hidden = borrador.aCredito && !borrador.pagaAhora;
  $('rotulo-cliente').textContent = borrador.aCredito ? 'Quién queda debiendo' : 'Cliente (opcional)';
  $('error-venta').textContent = '';
  const n = borrador.items.reduce((s, i) => s + i.cantidad, 0);
  $('ir-caja').hidden = !n;
  $('ir-caja').textContent = `Ver venta: ${n} ${n === 1 ? 'producto' : 'productos'}, ${plata(total)}`;
  guardarBorrador();
}
function verVender() {
  verTarjetas();
  $('canales').innerHTML = opciones('canal', N.CANALES, borrador.canal, 'canal');
  $('medios').innerHTML = opciones('medio', N.MEDIOS, borrador.medio, 'medio');
  $('pago-credito').checked = borrador.aCredito; $('pago-todo').checked = !borrador.aCredito;
  $('cliente').innerHTML = '<option value="">Sin elegir</option><option value="+">Agregar cliente nuevo</option>' + [...calculo.clientes.values()].sort(porNombre).map(c => `<option value="${esc(c.id)}">${esc(c.nombre)}${c.saldo > 0 ? ' (debe ' + plata(c.saldo) + ')' : ''}</option>`).join('');
  $('cliente').value = borrador.clienteId;
  $('paga').value = borrador.pagaAhora ? plata(borrador.pagaAhora) : '';
  $('vence').value = borrador.vence; $('fecha-venta').value = borrador.fecha; $('fecha-venta').max = N.dia(new Date());
  verLineas();
}

function verProductos() {
  const q = normal($('buscar-p').value.trim()), f = $('filtro-p').value, admin = esAdmin();
  const lista = [...calculo.productos.values()].filter(p => (f === 'archivados') === !!p.archivado && (f !== 'con' || p.stock > 0) && (f !== 'sin' || p.stock <= 0) && normal(p.nombre + ' ' + p.categoria).includes(q)).sort(porNombre);
  const jefe = config().personas.find(p => p.admin).nombre;
  $('ayuda-p').innerHTML = admin
    ? '<p><b>¿Llegó mercadería?</b> Si el producto es nuevo, usa “Agregar producto”. Si ya está en la lista, usa “Ingresar compra” en su fila.</p>'
    : `<p>Estás como ${esc(persona)}, que solo vende. Las compras y el stock los ingresa quien administra.</p>${Datos.enLinea ? '' : `<button type="button" data-a="cambiarPersona" data-nombre="${esc(jefe)}">Cambiar a ${esc(jefe)}</button>`}`;
  $('t-productos').innerHTML = lista.map(p => `<div class="fila p"><div><b>${esc(p.nombre)}</b><br><small>${esc(p.categoria)}</small></div>
    ${verStock(p.stock)}<div class="m">${plata(p.precio)}</div>
    ${admin ? `<div class="acciones"><button type="button" data-a="ingreso" data-id="${esc(p.id)}">Ingresar compra</button><button type="button" data-a="contar" data-id="${esc(p.id)}">Corregir stock</button><button type="button" data-a="producto" data-id="${esc(p.id)}">Editar</button></div>` : ''}</div>`).join('')
    || '<p class="vacio">No hay productos para mostrar aquí.</p>';
}

function verCreditos() {
  const lista = [...calculo.clientes.values()].sort((a, b) => b.atrasado - a.atrasado || b.saldo - a.saldo || porNombre(a, b));
  const debe = lista.filter(c => c.saldo > 0), s = k => debe.reduce((t, c) => t + c[k], 0);
  $('cifras-c').innerHTML = `<div><small>Por cobrar</small><b>${plata(s('saldo'))}</b></div><div class="r"><small>Atrasado</small><b>${plata(s('atrasado'))}</b></div><div><small>Clientes que deben</small><b>${debe.length}</b></div>`;
  $('l-clientes').innerHTML = lista.map(c => {
    const prox = c.cargos.filter(x => x.resta > 0 && x.vence && !x.atrasado).map(x => x.vence).sort()[0];
    return `<div class="fila"><div><b>${esc(c.nombre)}</b><br><small>${c.atrasado > 0 ? `<span class="neg">Atrasado ${plata(c.atrasado)}</span>` : c.saldo > 0 ? 'Vence el ' + diaCorto(prox) : 'No debe'}${c.telefono ? ' · ' + esc(c.telefono) : ''}</small></div>
    <div class="m">${c.saldo < 0 ? plata(-c.saldo) + '<small>a favor del cliente</small>' : plata(c.saldo)}</div>
    <div class="acciones">${c.saldo > 0 ? `<button type="button" class="principal" data-a="abono" data-id="${esc(c.id)}">Anotar abono</button>${enlaceWa(c.telefono, `Hola ${c.nombre}, te recuerdo que tu saldo pendiente es de ${plata(c.saldo)}. ¡Gracias!`, 'Recordar por WhatsApp')}` : ''}<button type="button" data-a="ficha" data-id="${esc(c.id)}">Ver detalle</button></div></div>`;
  }).join('') || '<p class="vacio">Aún no hay clientes. Se agregan aquí o al anotar una venta a crédito.</p>';
}
const enlaceWa = (tel, texto, rotulo) => `<a class="boton" target="_blank" rel="noopener noreferrer" href="https://wa.me/${N.telefonoWa(tel)}?text=${encodeURIComponent(texto)}">${rotulo}</a>`;

function verVentas() {
  const hoy = new Date(), per = $('periodo').value;
  const desde = { hoy: N.dia(hoy), semana: N.dia(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 6)), mes: N.dia(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), todo: null }[per];
  const r = N.resumir(estado, desde), admin = esAdmin();
  $('cifras-v').innerHTML = `<div><small>Vendido</small><b>${plata(r.vendido)}</b><small>${r.cantidad} ${r.cantidad === 1 ? 'venta' : 'ventas'}</small></div>
    <div><small>Dinero recibido</small><b>${plata(r.recibido)}</b><small>${N.MEDIOS.filter(m => r.porMedio[m]).map(m => m + ' ' + plata(r.porMedio[m])).join(' · ') || 'Ventas y abonos'}</small></div>
    <div><small>Vendido a crédito</small><b>${plata(r.aCredito)}</b></div>`;
  const lista = estado.ventas.filter(v => !desde || N.dia(v.fecha) >= desde).sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  $('t-ventas').innerHTML = lista.slice(0, limite).map(v => `<div class="fila ${v.anulada ? 'anulada' : ''}"><div><b class="q">${v.items.map(i => esc(i.cantidad + ' ' + i.nombre)).join(', ')}</b><br><small>${[fechaHora(v.fecha), v.canal, v.persona, calculo.clientes.get(v.clienteId)?.nombre].filter(Boolean).map(esc).join(' · ')}</small></div>
    <div class="m">${plata(v.total)}<small>${v.anulada ? 'Anulada' + (v.anuladaPor ? ' por ' + esc(v.anuladaPor) : '') : v.credito ? (v.pagado ? 'Pagó ' + plata(v.pagado) + '<br>' : '') + 'A crédito ' + plata(v.credito) : esc(v.medio)}</small></div>
    ${v.anulada || !admin ? '' : `<div class="acciones"><button type="button" class="texto peligro" data-a="anular" data-id="${esc(v.id)}">Anular</button></div>`}</div>`).join('')
    + (lista.length > limite ? '<p style="padding:16px 0"><button type="button" data-a="masVentas">Mostrar más</button></p>' : '')
    || '<p class="vacio">No hay ventas en este período.</p>';
}
function verDatos() {
  $('personas').innerHTML = config().personas.map((p, n) => `<div class="fila"><b>${esc(p.nombre)}<br><small>${p.activo === false ? 'Sin acceso' : p.admin ? 'Administra' : 'Vende'}</small></b><button type="button" data-a="persona" data-n="${n}">Editar</button></div>`).join('');
}

// ---------- Acciones ----------
const sello = fecha => ({ id: nuevoId(), fecha: N.momento(fecha), persona });
const hoyMax = () => `type="date" max="${N.dia(new Date())}"`;
const SOLO_ADMIN = new Set(['producto', 'ingreso', 'contar', 'anular', 'anularAbono', 'excel', 'respaldar', 'elegirRespaldo', 'persona', 'vaciar']);

async function descargar(nombre, blob) {
  if (window.descargaPropia) return window.descargaPropia(nombre, blob);
  const a = document.createElement('a'), u = URL.createObjectURL(blob);
  a.href = u; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  return true;
}
function clienteNuevo(despues) {
  ventana('Agregar cliente', campo('Nombre', 'nombre') + campo('WhatsApp (opcional)', 'telefono', '', 'inputmode="tel" placeholder="9 1234 5678"'), 'Agregar', async d => {
    const nombre = d.nombre.trim();
    if (!nombre) return 'Escribe el nombre.';
    if (estado.clientes.some(c => normal(c.nombre) === normal(nombre))) return 'Ya existe un cliente con ese nombre.';
    const c = { id: nuevoId(), nombre, telefono: d.telefono.trim(), nota: '' };
    if (despues) despues(c);
    if (!await guardar(['clientes', c])) return 'No se pudo guardar.';
  });
}

const acciones = {
  cerrar() { $('dlg').close(); },
  cambiarPersona({ nombre }) { persona = nombre; recordar('persona', nombre); dibujar(); },
  salir() {
    const n = Datos.estado.pendientes;
    ventana('Salir', `<p>${n ? `<b class="neg">Hay ${n} ${n === 1 ? 'cambio' : 'cambios'} sin enviar.</b> Si sales ahora se ${n === 1 ? 'pierde' : 'pierden'}. Espera a tener internet.` : 'Se cierra la sesión y se borra la copia de los datos de este equipo. Lo guardado en línea no se toca.'}</p>`, n ? 'Salir y perderlos' : 'Salir', async () => {
      try { await Datos.salir(); } catch (e) { console.error(e); }
      location.reload();
    });
  },
  irCaja() { $('caja').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); },
  agregar({ id }) {
    const i = borrador.items.find(x => x.productoId === id), p = calculo.productos.get(id);
    if (i) i.cantidad++; else borrador.items.push({ productoId: id, nombre: p.nombre, cantidad: 1, precio: p.precio });
    verLineas();
  },
  mas({ n }) { borrador.items[n].cantidad++; verLineas(); },
  menos({ n }) { if (borrador.items[n].cantidad > 1) borrador.items[n].cantidad--; verLineas(); },
  quitar({ n }) { borrador.items.splice(n, 1); verLineas(); },
  masVentas() { limite += 50; verVentas(); },

  producto({ id }) {
    const p = id && calculo.productos.get(id), cats = [...new Set(estado.productos.map(x => x.categoria).filter(Boolean))];
    ventana(p ? 'Editar producto' : 'Agregar producto',
      campo('Nombre (incluye talla o color si importa)', 'nombre', p?.nombre) + campo('Categoría (opcional)', 'categoria', p?.categoria, 'list="cats"') + `<datalist id="cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist>`
      + campo('Precio de venta', 'precio', p ? plata(p.precio) : '', NUM)
      + (p ? `<label><input type="checkbox" name="archivado" id="d-archivado" style="min-height:0" ${p.archivado ? 'checked' : ''}> Archivar: deja de aparecer para vender</label>`
        : campo('Cuántos hay', 'cantidad', '1', 'inputmode="numeric"')),
      p ? 'Guardar' : 'Agregar', async d => {
        const nombre = d.nombre.trim(), precio = N.leerMonto(d.precio);
        if (!nombre) return 'Escribe el nombre.';
        if (precio == null) return 'Escribe el precio.';
        if (estado.productos.some(x => x.id !== id && normal(x.nombre) === normal(nombre))) return 'Ya existe un producto con ese nombre. Usa “Ingresar compra” en su fila.';
        const r = { id: id || nuevoId(), nombre, categoria: d.categoria.trim(), precio, archivado: !!d.archivado }, pares = [['productos', r]];
        if (!p) {
          const cantidad = N.leerMonto(d.cantidad) || 0;
          if (cantidad) pares.push(['movimientos', { ...sello(), productoId: r.id, cantidad, motivo: 'Compra' }]);
        }
        if (!await guardar(...pares)) return 'No se pudo guardar.';
      });
  },
  ingreso({ id }) {
    const p = calculo.productos.get(id);
    ventana('Ingresar compra', `<p>${esc(p.nombre)}. Ahora: ${p.stock}.</p>` + campo('Cuántos llegaron', 'cantidad', '', 'inputmode="numeric"') + campo('Fecha (vacía si es hoy)', 'fecha', '', hoyMax()), 'Ingresar', async d => {
      const cantidad = N.leerMonto(d.cantidad);
      if (!cantidad) return 'Escribe cuántos llegaron.';
      if (!await guardar(['movimientos', { ...sello(d.fecha), productoId: id, cantidad, motivo: 'Compra' }])) return 'No se pudo guardar.';
    });
  },
  contar({ id }) {
    const p = calculo.productos.get(id);
    ventana('Corregir stock', `<p>${esc(p.nombre)}. El sistema dice ${p.stock}.</p>` + campo('Cuántos hay de verdad', 'hay', '', 'inputmode="numeric"') + `<label class="campo">Motivo<select name="motivo" id="d-motivo"><option>Conteo</option><option>Dañado o perdido</option><option>Uso propio o regalo</option></select></label>`, 'Corregir', async d => {
      const hay = N.leerMonto(d.hay);
      if (hay == null) return 'Escribe cuántos hay.';
      const cantidad = hay - calculo.productos.get(id).stock;
      if (cantidad && !await guardar(['movimientos', { ...sello(), productoId: id, cantidad, motivo: d.motivo }])) return 'No se pudo guardar.';
    });
  },
  lista() {
    const texto = 'Productos disponibles:\n' + [...calculo.productos.values()].filter(p => !p.archivado && p.stock > 0).sort(porNombre).map(p => `• ${p.nombre}: ${plata(p.precio)}`).join('\n');
    ventana('Lista para WhatsApp', `<textarea id="d-lista" aria-label="Lista de productos">${esc(texto)}</textarea><div class="acciones"><button type="button" data-a="copiar">Copiar</button>${enlaceWa('', texto, 'Abrir WhatsApp')}</div>`);
  },
  async copiar() {
    try { await navigator.clipboard.writeText($('d-lista').value); $('dlg-e').textContent = ''; avisar('Lista copiada.'); }
    catch { $('d-lista').select(); $('dlg-e').textContent = 'No se pudo copiar solo. El texto quedó seleccionado para copiarlo.'; }
  },

  clienteNuevo() { clienteNuevo(); },
  abono({ id }) {
    const c = calculo.clientes.get(id);
    ventana('Anotar abono', `<p>${esc(c.nombre)} debe ${plata(c.saldo)}.</p>` + campo('Cuánto abona', 'monto', '', NUM) + `<fieldset class="opciones"><legend>Medio de pago</legend><div>${opciones('medio', N.MEDIOS, 'Efectivo', 'd-medio')}</div></fieldset>` + campo('Fecha (vacía si es hoy)', 'fecha', '', hoyMax()), 'Anotar abono', async d => {
      const { error, abono } = N.crearAbono(id, N.leerMonto(d.monto), calculo, { ...sello(d.fecha), medio: d.medio });
      if (error) return error;
      if (!await guardar(['abonos', abono])) return 'No se pudo guardar.';
      const queda = calculo.clientes.get(id).saldo;
      avisar(queda ? `Abono anotado. Queda debiendo ${plata(queda)}.` : 'Abono anotado. Ya no debe nada.', enlaceWa(c.telefono, `Hola ${c.nombre}, recibimos tu abono de ${plata(abono.monto)}. ${queda ? 'Tu saldo es ' + plata(queda) + '.' : 'Tu deuda quedó pagada.'} ¡Gracias!`, 'Enviar comprobante'));
    });
  },
  ficha({ id }) {
    const c = calculo.clientes.get(id), admin = esAdmin();
    // La cuenta completa, en orden, para que se vea de dónde sale lo que debe.
    const cuenta = [...c.cargos.map(x => ({ fecha: x.fecha, x })), ...c.abonos.map(a => ({ fecha: a.fecha, a }))].sort((p, q) => (p.fecha < q.fecha ? -1 : 1));
    ventana(c.nombre, `<ul class="cuenta">${cuenta.map(({ x, a }) => x
      ? `<li><span>Compró ${esc(x.detalle)}<br><small>${fechaCorta(x.fecha)}</small></span><b>${plata(x.total)}</b></li>
         ${x.pagado ? `<li><span>Pagó al comprar</span><b>${plata(-x.pagado)}</b></li>` : ''}`
      : `<li><span>Abonó<br><small>${fechaCorta(a.fecha)} · ${esc(a.medio)} · ${esc(a.persona)}</small>${admin ? ` <button type="button" class="texto peligro" data-a="anularAbono" data-id="${esc(a.id)}">Anular</button>` : ''}</span><b>${plata(-a.monto)}</b></li>`).join('') || '<li>No tiene compras a crédito.</li>'}
      <li class="saldo"><span>${c.saldo < 0 ? 'A favor del cliente' : 'Debe'}</span><b>${plata(Math.abs(c.saldo))}</b></li></ul>
      ${c.cargos.some(x => x.resta) ? `<div><b>Falta pagar</b><ul>${c.cargos.filter(x => x.resta).map(x => `<li><span>${esc(x.detalle)}<br><small class="${x.atrasado ? 'neg' : ''}">${x.vence ? (x.atrasado ? 'Atrasado, venció el ' : 'Vence el ') + diaCorto(x.vence) : ''}</small></span><b>${plata(x.resta)}</b></li>`).join('')}</ul>${c.abonos.length && c.cargos.length > 1 ? '<small>Los abonos pagan primero la compra más antigua.</small>' : ''}</div>` : ''}
      ${admin ? campo('Nombre', 'nombre', c.nombre) + campo('WhatsApp', 'telefono', c.telefono, 'inputmode="tel"') : ''}`,
    admin ? 'Guardar' : '', admin && (async d => {
      if (!d.nombre.trim()) return 'Escribe el nombre.';
      if (estado.clientes.some(x => x.id !== id && normal(x.nombre) === normal(d.nombre.trim()))) return 'Ya existe un cliente con ese nombre.';
      if (!await guardar(['clientes', { id, nombre: d.nombre.trim(), telefono: d.telefono.trim(), nota: c.nota }])) return 'No se pudo guardar.';
    }));
  },
  anular({ id }) { anular('ventas', id, 'Anular venta', 'Los productos vuelven al stock y se descuenta la deuda, si había. Queda en la lista como anulada.'); },
  anularAbono({ id }) { anular('abonos', id, 'Anular abono', 'El monto vuelve a sumarse a la deuda.'); },

  async excel() {
    avisar('Preparando el Excel…');
    try { if (await descargar(`inventario-${N.dia(new Date())}.xlsx`, await crearExcel(estado))) avisar('Excel listo.'); else avisar('No se descargó el Excel.'); }
    catch (e) { console.error(e); avisar('No se pudo crear el Excel. Intenta de nuevo.'); }
  },
  async respaldar() {
    try { avisar(await descargar(`respaldo-${N.dia(new Date())}.json`, new Blob([JSON.stringify({ tipo: 'inventario-ventas', version: 1, estado })], { type: 'application/json' })) ? 'Respaldo listo. Tiene nombres y deudas: guárdalo en un lugar privado.' : 'No se descargó el respaldo.'); }
    catch (e) { console.error(e); avisar('No se pudo descargar el respaldo.'); }
  },
  elegirRespaldo() { $('archivo').click(); },
  persona({ n }) {
    const p = n != null && config().personas[n];
    if (Datos.enLinea) return personaEnLinea(p);
    ventana(p ? 'Editar persona' : 'Agregar persona', campo('Nombre', 'nombre', p ? p.nombre : '') + `<label class="campo">Qué hace<select name="rol" id="d-rol"><option value="">Vende: anota ventas y abonos</option><option value="1" ${p?.admin ? 'selected' : ''}>Administra: maneja productos, corrige y anula</option></select></label>`, 'Guardar', async d => {
      const nombre = d.nombre.trim(), personas = [...config().personas];
      if (!nombre) return 'Escribe el nombre.';
      if (personas.some((x, k) => k !== Number(n ?? -1) && normal(x.nombre) === normal(nombre))) return 'Ya existe esa persona.';
      const nueva = { nombre, admin: !!d.rol };
      if (p) personas[n] = nueva; else personas.push(nueva);
      if (!personas.some(x => x.admin)) return 'Al menos una persona debe administrar.';
      if (p && p.nombre === persona) { persona = nombre; recordar('persona', nombre); }
      if (!await guardar(['config', { ...config(), personas }])) return 'No se pudo guardar.';
    });
  },
  vaciar() {
    const ej = config().ejemplo;
    ventana(ej ? 'Empezar en blanco' : 'Borrar todo', `<p>${ej ? 'Se borran los datos de ejemplo y lo que hayas anotado en este equipo.' : 'Se borran productos, clientes, ventas y abonos de este equipo. No se puede deshacer. Descarga antes un respaldo.'}</p>` + (ej ? '' : campo('Escribe BORRAR para confirmar', 'ok')), ej ? 'Empezar en blanco' : 'Borrar todo', async d => {
      if (!ej && d.ok.trim().toUpperCase() !== 'BORRAR') return 'Escribe BORRAR para confirmar.';
      await Datos.reemplazarTodo({ config: [{ ...config(), ejemplo: false }] });
      borrador = ventaVacia();
      await refrescar();
      avisar('Listo. Parte agregando tus productos.');
    });
  },
};
function personaEnLinea(p) {
  const yo = p && p.id === Datos.sesion.id;
  const rol = `<label class="campo">Qué hace<select name="rol" id="d-rol"><option value="">Vende: anota ventas, abonos y clientes</option><option value="1" ${p?.admin ? 'selected' : ''}>Administra: maneja productos, corrige y anula</option>${p ? `<option value="fuera" ${p.activo ? '' : 'selected'}>Sin acceso: ya no puede entrar</option>` : ''}</select></label>`;
  ventana(p ? 'Editar persona' : 'Agregar persona', campo('Nombre', 'nombre', p ? p.nombre : '', 'maxlength="120"')
    + (p ? '' : campo('Correo', 'correo', '', 'type="email" autocomplete="off"') + campo('Contraseña inicial (mínimo 8)', 'clave', '', 'autocomplete="off"') + '<small>Entrégasela en persona. Después puede cambiarla con “Olvidé mi contraseña”.</small>')
    + (yo ? '<small>No puedes quitarte a ti la administración.</small>' : rol), 'Guardar', async d => {
    const nombre = d.nombre.trim(), admin = d.rol === '1';
    if (!nombre) return 'Escribe el nombre.';
    if (config().personas.some(x => x.id !== p?.id && normal(x.nombre) === normal(nombre))) return 'Ya existe una persona con ese nombre.';
    if (!p && d.clave.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
    if (!navigator.onLine) return 'Para esto se necesita internet.';
    try {
      if (!p) await Datos.agregarPersona({ nombre, correo: d.correo.trim(), clave: d.clave, admin });
      else await Datos.editarPersona(p.id, yo ? { nombre } : d.rol === 'fuera' ? { nombre, admin: false, activo: false } : { nombre, admin, activo: true });
    } catch (e) { return EnLinea.mensaje(e); }
    avisar(p ? 'Persona actualizada.' : 'Listo. Ya puede entrar con su correo y esa contraseña.');
  });
}
function anular(tabla, id, titulo, texto) {
  ventana(titulo, `<p>${texto}</p>`, titulo, async () => {
    const r = estado[tabla].find(x => x.id === id);
    if (!await guardar([tabla, { ...r, anulada: new Date().toISOString(), anuladaPor: persona }])) return 'No se pudo guardar.';
  });
}

// ---------- Eventos ----------
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b || (SOLO_ADMIN.has(b.dataset.a) && !esAdmin())) return;
  acciones[b.dataset.a](b.dataset);
});
document.addEventListener('focusout', e => {
  if (!e.target.matches('[data-plata],#paga')) return;
  const n = N.leerMonto(e.target.value);
  e.target.value = n == null ? '' : plata(n);
});
$('caja').addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.precio) borrador.items[t.dataset.precio].precio = N.leerMonto(t.value);
  else if (t.name === 'canal') borrador.canal = t.value;
  else if (t.name === 'medio') borrador.medio = t.value;
  else if (t.name === 'pago') borrador.aCredito = t.value === 'credito';
  else if (t.id === 'paga') borrador.pagaAhora = N.leerMonto(t.value);
  else if (t.id === 'vence') borrador.vence = t.value;
  else if (t.id === 'fecha-venta') borrador.fecha = t.value;
  else if (t.id === 'cliente') {
    if (t.value === '+') { t.value = borrador.clienteId; clienteNuevo(c => { borrador.clienteId = c.id; }); return; }
    borrador.clienteId = t.value;
  }
  verTotales();
});
$('caja').addEventListener('submit', async e => {
  e.preventDefault();
  if (ocupado) return;
  ocupado = true;
  try {
    const { error, venta } = N.crearVenta(borrador, sello(borrador.fecha));
    if (error) { $('error-venta').textContent = error; return; }
    const antes = borrador;
    borrador = { ...ventaVacia(), canal: antes.canal, medio: antes.medio };
    if (!await guardar(['ventas', venta])) { borrador = antes; dibujar(); return; }
    $('buscar').value = ''; verTarjetas();
    const c = calculo.clientes.get(venta.clienteId);
    const texto = `${c ? 'Hola ' + c.nombre + '. ' : ''}Detalle de tu compra:\n${venta.items.map(i => `• ${i.cantidad} ${i.nombre}: ${plata(i.cantidad * i.precio)}`).join('\n')}\nTotal: ${plata(venta.total)}${venta.credito ? `\nPagado: ${plata(venta.pagado)}\nPendiente de esta compra: ${plata(venta.credito)}, a pagar hasta el ${diaCorto(venta.vence)}` : ''}\n¡Gracias!`;
    avisar('Venta registrada por ' + plata(venta.total) + '.', enlaceWa(c?.telefono, texto, 'Enviar detalle') + (esAdmin() ? `<button type="button" data-a="anular" data-id="${venta.id}">Anular</button>` : ''));
    scrollTo(0, 0);
  } finally { ocupado = false; }
});
$('caja').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.blur(); } });
$('caja').addEventListener('focusout', () => setTimeout(() => { if (porDibujar && !escribiendo()) refrescar(); }, 400));
$('buscar').addEventListener('input', verTarjetas);
$('buscar-p').addEventListener('input', verProductos);
$('filtro-p').addEventListener('change', verProductos);
$('periodo').addEventListener('change', () => { limite = 50; verVentas(); });
$('persona').addEventListener('change', e => acciones.cambiarPersona({ nombre: e.target.value }));
$('archivo').addEventListener('change', async e => {
  const archivo = e.target.files[0];
  e.target.value = '';
  if (!archivo) return;
  let d;
  try {
    d = JSON.parse(await archivo.text());
    if (d.tipo !== 'inventario-ventas' || d.version !== 1 || !N.esValido(d.estado)) throw 0;
  } catch { return avisar('Ese archivo no es un respaldo de esta página.'); }
  ventana('Recuperar respaldo', `<p>Tiene ${d.estado.productos.length} productos, ${d.estado.clientes.length} clientes y ${d.estado.ventas.length} ventas. Reemplaza todo lo que hay ahora en este equipo.</p>`, 'Reemplazar', async () => {
    try { await Datos.reemplazarTodo(d.estado); } catch { return 'No se pudo guardar.'; }
    await refrescar(); avisar('Respaldo recuperado.');
  });
});
// El acceso flotante sobra cuando la venta ya está a la vista.
new IntersectionObserver(([x]) => { $('ir-caja').classList.toggle('visto', x.isIntersecting); }, { rootMargin: '0px 0px -160px' }).observe($('caja'));
addEventListener('hashchange', () => { dibujar(); scrollTo(0, 0); });
(async () => {
  if (window.FIREBASE) {
    window.Datos = await ingresar(window.FIREBASE);
    Datos.alEstado(verAvisos);
    Datos.alFallar(t => avisar('Un cambio no se guardó: ' + t + ' Revísalo y anótalo de nuevo.'));
    Datos.alQuedarFuera(async () => { sessionStorage.setItem('inventario.aviso', 'Tu cuenta ya no tiene acceso.'); await Datos.salir().catch(() => {}); location.reload(); });
  } else if (!(await Datos.cargar()).config.length) await Datos.reemplazarTodo(datosDeEjemplo());
  Datos.alCambiar(cambioAjeno);
  await refrescar();
  document.querySelector('header').hidden = document.querySelector('main').hidden = false;
})();
}
