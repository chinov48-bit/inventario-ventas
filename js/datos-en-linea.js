// Datos compartidos en Firebase. Ofrece las mismas funciones que js/datos.js, más las cuentas.
//
// Lecturas: Firebase cobra (o descuenta del plan gratis) cada documento leído. Por eso cada equipo
// conserva una copia y al abrir pide solo lo modificado desde la última vez. Nada se borra nunca
// en la base, así que una copia más los cambios nuevos siempre da el total correcto.
(function () {
  const TABLAS = ['productos', 'clientes', 'movimientos', 'ventas', 'abonos'];
  const MARGEN = 2 * 60 * 1000; // se relee un poco hacia atrás por si dos equipos guardaron casi a la vez
  let F, cfg, app, auth, db, saliendo = false;

  function cargarBiblioteca() {
    if (window.FB) return Promise.resolve();
    return new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'vendor/firebase.js';
      s.onload = ok;
      s.onerror = () => mal(new Error('No se pudo cargar la conexión.'));
      document.head.append(s);
    });
  }
  const crearAuth = (a, persistence) => {
    const x = F.initializeAuth(a, { persistence });
    if (cfg.emulador) F.connectAuthEmulator(x, 'http://127.0.0.1:' + cfg.emulador.auth, { disableWarnings: true });
    return x;
  };
  function crearDb() {
    db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager(), cacheSizeBytes: F.CACHE_SIZE_UNLIMITED }) });
    if (cfg.emulador) F.connectFirestoreEmulator(db, '127.0.0.1', cfg.emulador.firestore);
  }

  const MENSAJES = {
    'auth/invalid-credential': 'El correo o la contraseña no coinciden.', 'auth/wrong-password': 'El correo o la contraseña no coinciden.', 'auth/user-not-found': 'El correo o la contraseña no coinciden.',
    'auth/invalid-email': 'Revisa el correo.', 'auth/user-disabled': 'Esta cuenta está desactivada.',
    'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos.', 'auth/network-request-failed': 'No hay conexión a internet.', unavailable: 'No hay conexión a internet.',
    'auth/email-already-in-use': 'Ese correo ya tiene una cuenta con otra contraseña.', 'auth/weak-password': 'La contraseña es muy corta.',
    'auth/operation-not-allowed': 'Falta activar el ingreso con correo y contraseña en Firebase.', 'permission-denied': 'Tu cuenta no tiene permiso para hacer esto.',
  };
  const mensaje = e => MENSAJES[e?.code] || 'No se pudo completar. Intenta de nuevo.';

  const claveMarca = uid => 'inventario.nube.' + cfg.projectId + '.' + uid;
  const leerMarca = uid => { try { return JSON.parse(localStorage.getItem(claveMarca(uid))) || {}; } catch { return {}; } };
  const guardarMarca = (uid, m) => { try { localStorage.setItem(claveMarca(uid), JSON.stringify(m)); } catch {} };

  async function iniciar(configuracion) {
    cfg = configuracion;
    await cargarBiblioteca();
    F = window.FB;
    app = F.initializeApp(cfg);
    auth = crearAuth(app, [F.indexedDBLocalPersistence, F.browserLocalPersistence]);
    auth.languageCode = 'es';
    crearDb();
    await auth.authStateReady();
    // Sin sesión no debe quedar copia de los datos en el equipo.
    if (!auth.currentUser) await borrarCopia();
    return !!auth.currentUser;
  }
  const yaIniciado = async () => (await F.getDoc(F.doc(db, 'config', 'estado'))).exists();
  const entrar = (correo, clave) => F.signInWithEmailAndPassword(auth, correo, clave);
  const recuperarClave = correo => F.sendPasswordResetEmail(auth, correo);

  // Crea la cuenta, o entra en ella si ya se había creado en un intento anterior que quedó a medias.
  async function crearCuenta(con, correo, clave) {
    try { return (await F.createUserWithEmailAndPassword(con, correo, clave)).user.uid; }
    catch (e) {
      if (e.code !== 'auth/email-already-in-use') throw e;
      try { return (await F.signInWithEmailAndPassword(con, correo, clave)).user.uid; } catch { throw e; }
    }
  }
  const sello = () => ({ creado: F.serverTimestamp(), modificado: F.serverTimestamp() });
  async function primeraVez(nombre, correo, clave) {
    const uid = await crearCuenta(auth, correo, clave), lote = F.writeBatch(db);
    lote.set(F.doc(db, 'miembros', uid), { id: uid, nombre, admin: true, activo: true, ...sello() });
    lote.set(F.doc(db, 'config', 'estado'), { iniciado: true });
    await lote.commit();
  }

  async function borrarCopia() {
    for (const k of Object.keys(localStorage)) if (k.startsWith('inventario.nube.') || k === 'inventario.borrador') localStorage.removeItem(k);
    await F.clearIndexedDbPersistence(db).catch(() => {}); // si hay otra pestaña abierta, se limpia al volver a cargar
  }
  async function salir() {
    saliendo = true;
    await F.signOut(auth);
    await F.terminate(db);
    await borrarCopia();
  }

  // Abre los datos de la cuenta que entró. Devuelve null si esa cuenta no está autorizada.
  async function abrir() {
    const uid = auth.currentUser.uid;
    const refYo = F.doc(db, 'miembros', uid);
    // Si ya entró antes en este equipo, abre con la copia; si le quitaron el acceso, la escucha de miembros lo detecta.
    let mio = await F.getDocFromCache(refYo).catch(() => null);
    if (!mio?.data()?.activo) mio = await F.getDoc(refYo).catch(e => { if (e.code === 'permission-denied') return null; throw e; });
    if (!mio?.exists() || !mio.data().activo) return null;

    const memoria = Object.fromEntries(TABLAS.map(t => [t, new Map()]));
    const miembros = new Map([[uid, mio.data()]]);
    const marca = leerMarca(uid), pendientes = new Set(), avisos = { cambio() {}, estado() {}, fallo() {}, fuera() {} };
    const bajas = [];
    let conectado = false, reloj;
    const cambio = () => { clearTimeout(reloj); reloj = setTimeout(() => avisos.cambio(), 60); };
    const limpio = d => { const { creado, modificado, personaId, ...r } = d.data({ serverTimestamps: 'estimate' }); return r; };
    // Vuelve a tomar un registro desde la copia local: sirve cuando la base rechaza un cambio.
    async function releer(t, id) {
      const d = await F.getDocFromCache(F.doc(db, t, id)).catch(() => null);
      if (d?.exists()) memoria[t].set(id, limpio(d)); else memoria[t].delete(id);
      cambio();
    }
    // Los cambios hechos aquí y aún sin confirmar no aparecen en las consultas por fecha del servidor,
    // así que se cuentan aparte.
    const pendientesDe = t => [...pendientes].filter(k => k.startsWith(t + '/')).length;
    function marcarPendientes(registros, si) {
      for (const [t, id] of registros) si ? pendientes.add(t + '/' + id) : pendientes.delete(t + '/' + id);
      avisos.estado();
    }
    function sinPermiso(e) { if (e.code === 'permission-denied') avisos.fuera(); else console.error(e); }

    const heredados = []; // quedaron por enviar la última vez que se cerró la página
    const listas = TABLAS.map(async t => {
      const col = F.collection(db, t);
      const copia = await F.getDocsFromCache(col).catch(() => ({ size: 0, docs: [] }));
      copia.docs.forEach(d => { memoria[t].set(d.id, limpio(d)); if (d.metadata.hasPendingWrites) heredados.push([t, d.id]); });
      // Si falta parte de la copia (el navegador la borró), se lee todo de nuevo.
      if (!marca[t] || copia.size < marca[t].n) marca[t] = { ms: 0, n: 0, completa: false };
      const desde = marca[t].ms, { completa } = marca[t];
      const consulta = F.query(col, F.where('modificado', '>', F.Timestamp.fromMillis(Math.max(0, desde - MARGEN))));
      await new Promise((ok, mal) => {
        if (completa) ok();
        bajas.push(F.onSnapshot(consulta, { includeMetadataChanges: true }, s => {
          for (const c of s.docChanges()) {
            if (c.type === 'removed') releer(t, c.doc.id); else memoria[t].set(c.doc.id, limpio(c.doc));
          }
          if (s.docChanges().length) cambio();
          const antes = conectado;
          conectado = !s.metadata.fromCache;
          if (antes !== conectado) avisos.estado();
          // La marca avanza solo con datos confirmados por la base y completos hasta ese momento.
          if (!s.metadata.fromCache) {
            let ms = marca[t].ms;
            for (const d of s.docs) if (!d.metadata.hasPendingWrites) ms = Math.max(ms, d.data().modificado.toMillis());
            const n = memoria[t].size - pendientesDe(t);
            if (!marca[t].completa || ms !== marca[t].ms || n !== marca[t].n) { marca[t] = { ms, n, completa: true }; guardarMarca(uid, marca); }
            ok();
          }
        }, e => { sinPermiso(e); mal(e); }));
      });
    });
    bajas.push(F.onSnapshot(F.collection(db, 'miembros'), s => {
      s.docs.forEach(d => miembros.set(d.id, d.data()));
      if (!miembros.get(uid).activo) return avisos.fuera();
      cambio();
    }, sinPermiso));

    const plazo = new Promise((_, mal) => setTimeout(() => mal(Object.assign(new Error('sin conexión'), { code: 'unavailable' })), 25000));
    try { await Promise.race([Promise.all(listas), plazo]); }
    catch (e) { bajas.forEach(b => b()); if (e.code === 'permission-denied') return null; throw e; }
    if (heredados.length) {
      marcarPendientes(heredados, true);
      F.waitForPendingWrites(db).then(async () => { await Promise.all(heredados.map(([t, id]) => releer(t, id))); marcarPendientes(heredados, false); }).catch(() => {});
    }
    F.onAuthStateChanged(auth, u => { if (!u && !saliendo) location.reload(); });

    // Espera la confirmación unos segundos. Sin internet, el cambio queda en este equipo y se envía solo al volver.
    async function enviar(lote, registros) {
      let respondido = false;
      marcarPendientes(registros, true);
      const envio = lote.commit().then(() => marcarPendientes(registros, false), async e => {
        marcarPendientes(registros, false);
        await Promise.all(registros.map(([t, id]) => releer(t, id)));
        if (respondido) avisos.fallo(mensaje(e)); else throw e;
      });
      try { await Promise.race([envio, new Promise(r => setTimeout(r, navigator.onLine ? 5000 : 300))]); }
      finally { respondido = true; }
    }

    return {
      TABLAS: ['config', ...TABLAS], persiste: true, enLinea: true,
      get sesion() { return miembros.get(uid); },
      get estado() { return { conectado, pendientes: pendientes.size }; },
      async cargar() {
        const personas = [...miembros.values()].map(({ id, nombre, admin, activo }) => ({ id, nombre, admin, activo }));
        return { config: [{ id: 'config', personas, ejemplo: false }], ...Object.fromEntries(TABLAS.map(t => [t, [...memoria[t].values()]])) };
      },
      async guardar(pares) {
        const lote = F.writeBatch(db), tocados = [];
        for (const [t, r] of pares) {
          const ref = F.doc(db, t, r.id), previo = memoria[t].get(r.id);
          if (previo) {
            const cambios = Object.fromEntries(Object.entries(r).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(previo[k])));
            if (!Object.keys(cambios).length) continue;
            lote.update(ref, { ...cambios, modificado: F.serverTimestamp() });
          } else lote.set(ref, { ...r, ...('persona' in r ? { personaId: uid } : {}), ...sello() });
          memoria[t].set(r.id, { ...previo, ...r });
          tocados.push([t, r.id]);
        }
        if (tocados.length) await enviar(lote, tocados);
      },
      // La cuenta nueva se crea en una conexión aparte, para no cerrar la sesión de quien administra.
      async agregarPersona({ nombre, correo, clave, admin }) {
        const otra = F.initializeApp(cfg, 'alta-' + Date.now());
        try {
          const id = await crearCuenta(crearAuth(otra, F.inMemoryPersistence), correo, clave), lote = F.writeBatch(db);
          lote.set(F.doc(db, 'miembros', id), { id, nombre, admin, activo: true, ...sello() });
          await lote.commit();
        } finally { F.deleteApp(otra).catch(() => {}); }
      },
      async editarPersona(id, cambios) {
        const lote = F.writeBatch(db);
        lote.update(F.doc(db, 'miembros', id), { ...cambios, modificado: F.serverTimestamp() });
        await lote.commit();
      },
      alCambiar(f) { avisos.cambio = f; }, alEstado(f) { avisos.estado = f; }, alFallar(f) { avisos.fallo = f; }, alQuedarFuera(f) { avisos.fuera = f; },
      salir,
    };
  }

  window.EnLinea = { iniciar, yaIniciado, entrar, recuperarClave, primeraVez, abrir, salir, mensaje };
})();
