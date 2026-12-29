// Pantalla de ingreso de la versión en línea. Termina cuando hay una cuenta autorizada y sus datos abiertos.
window.ingresar = async function (configuracion) {
  const caja = document.getElementById('ingreso');
  const pantalla = html => { caja.innerHTML = '<h1>Inventario y ventas</h1>' + html; caja.hidden = false; };
  const espera = texto => pantalla(`<p role="status">${texto}</p>`);
  const campo = (rotulo, id, tipo, extra) => `<label class="campo">${rotulo}<input id="${id}" type="${tipo}" required ${extra}></label>`;
  const error = t => { caja.querySelector('.error').textContent = t; };

  // Muestra un formulario y reintenta hasta que la acción resulte.
  function formulario(html, accion) {
    pantalla(html);
    return new Promise(listo => {
      const f = caja.querySelector('form'), boton = f.querySelector('.principal');
      f.addEventListener('submit', async e => {
        e.preventDefault();
        if (boton.disabled) return;
        boton.disabled = true; error('');
        try { listo(await accion(id => f.querySelector('#' + id).value.trim())); }
        catch (x) { if (!x.code) console.error(x); error(x.texto || EnLinea.mensaje(x)); }
        finally { boton.disabled = false; }
      });
    });
  }
  const pedirIngreso = aviso => {
    const p = formulario(`<form>${aviso ? `<p class="alerta">${aviso}</p>` : ''}
      ${campo('Correo', 'i-correo', 'email', 'autocomplete="username"')}${campo('Contraseña', 'i-clave', 'password', 'autocomplete="current-password"')}
      <p class="error" role="alert"></p><button class="principal">Entrar</button><button type="button" class="texto" id="i-olvido">Olvidé mi contraseña</button></form>`,
    v => EnLinea.entrar(v('i-correo'), caja.querySelector('#i-clave').value));
    caja.querySelector('#i-olvido').onclick = async () => {
      const correo = caja.querySelector('#i-correo').value.trim();
      if (!correo) return error('Escribe tu correo y vuelve a tocar “Olvidé mi contraseña”.');
      try { await EnLinea.recuperarClave(correo); error('Si ese correo tiene cuenta, recibirá un mensaje para cambiar la contraseña. Revisa también el correo no deseado.'); }
      catch (x) { error(EnLinea.mensaje(x)); }
    };
    return p;
  };
  const crearPrimera = () => formulario(`<form><h2>Primera vez</h2><p>Crea la cuenta de quien administra. Después, desde ahí, se agregan las demás personas.</p>
    ${campo('Nombre', 'i-nombre', 'text', 'maxlength="120" autocomplete="name"')}${campo('Correo', 'i-correo', 'email', 'autocomplete="username"')}${campo('Contraseña (mínimo 8)', 'i-clave', 'password', 'minlength="8" autocomplete="new-password"')}
    <p class="error" role="alert"></p><button class="principal">Crear cuenta</button></form>`,
  v => EnLinea.primeraVez(v('i-nombre'), v('i-correo'), caja.querySelector('#i-clave').value));

  const reintentar = x => new Promise(r => {
    pantalla(`<p class="alerta">${EnLinea.mensaje(x)}</p><button class="principal">Reintentar</button>`);
    caja.querySelector('button').onclick = () => { espera('Conectando…'); r(); };
  });

  espera('Conectando…');
  let conSesion;
  try { conSesion = await EnLinea.iniciar(configuracion); }
  catch (x) { console.error(x); await reintentar(x); location.reload(); return new Promise(() => {}); }
  let aviso = sessionStorage.getItem('inventario.aviso') || '';
  sessionStorage.removeItem('inventario.aviso');
  if (!conSesion) {
    for (;;) {
      try { if (await EnLinea.yaIniciado()) await pedirIngreso(aviso); else await crearPrimera(); break; }
      catch (x) { await reintentar(x); }
    }
  }
  for (;;) {
    espera('Abriendo los datos…');
    try {
      const datos = await EnLinea.abrir();
      if (datos) { caja.hidden = true; caja.innerHTML = ''; return datos; }
      await EnLinea.salir();
      sessionStorage.setItem('inventario.aviso', 'Esa cuenta no tiene acceso. Pídeselo a quien administra.');
      location.reload();
      return new Promise(() => {});
    } catch (x) { await reintentar(x); }
  }
};
