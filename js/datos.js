// Guarda los datos en este navegador (versión de prueba).
// La versión en línea usa js/datos-en-linea.js, que ofrece las mismas funciones.
(function () {
  const TABLAS = ['config', 'productos', 'clientes', 'movimientos', 'ventas', 'abonos'];
  const clave = t => 'inventario.v1.' + t;
  let memoria = null; // respaldo si el navegador no permite guardar

  function leer(t) {
    if (memoria) return memoria[t];
    const texto = localStorage.getItem(clave(t));
    return texto ? JSON.parse(texto) : [];
  }
  function escribir(t, filas) {
    if (memoria) memoria[t] = filas;
    else localStorage.setItem(clave(t), JSON.stringify(filas));
  }
  try { localStorage.setItem('inventario.prueba', '1'); localStorage.removeItem('inventario.prueba'); }
  catch { memoria = Object.fromEntries(TABLAS.map(t => [t, []])); }

  window.Datos = {
    TABLAS,
    persiste: !memoria,
    async cargar() { return Object.fromEntries(TABLAS.map(t => [t, leer(t)])); },
    // pares: [[tabla, registro], ...]. Agrega cada registro, o reemplaza el que tenga el mismo id.
    async guardar(pares) {
      for (const [tabla, registro] of pares) {
        const filas = leer(tabla), n = filas.findIndex(f => f.id === registro.id);
        if (n < 0) filas.push(registro); else filas[n] = registro;
        escribir(tabla, filas);
      }
    },
    async reemplazarTodo(estado) {
      const antes = Object.fromEntries(TABLAS.map(t => [t, leer(t)]));
      try { for (const t of TABLAS) escribir(t, estado[t] || []); }
      catch (e) { for (const t of TABLAS) escribir(t, antes[t]); throw e; }
    },
    // Avisa cuando otra pestaña de este mismo navegador cambia los datos.
    alCambiar(f) { addEventListener('storage', e => { if (e.key?.startsWith('inventario.v1.')) f(); }); },
  };
})();
