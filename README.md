# Inventario y ventas

Página para llevar productos, stock, ventas, créditos con abonos y descarga a Excel. Funciona en celular y computador, sin instalar nada.

## Dos modos

`js/configuracion.js` decide cuál se usa.

| | De prueba (`null`) | En línea (con `firebaseConfig`) |
|---|---|---|
| Datos | Solo en ese navegador | Compartidos en Firebase |
| Ingreso | Sin contraseña | Correo y contraseña |
| Permisos | Solo en la pantalla | En la base, con `firestore.rules` |

No subir nunca respaldos ni Excel a este repositorio: tienen nombres y deudas.

## Probar

Extraer el ZIP completo y abrir `index.html` en el navegador. O generar la versión de un solo archivo, que se abre con doble clic: `node armar-un-archivo.js`. Para publicarla: GitHub, Settings, Pages, rama `main`, carpeta raíz.

Pruebas de las reglas de negocio (Node 20 o superior): `node --test pruebas/*.test.js`

## Archivos

| Archivo | Qué hace |
|---|---|
| `js/negocio.js` | Reglas: stock, ventas, deudas, abonos, atrasos |
| `js/configuracion.js` | Elige modo de prueba o en línea |
| `js/datos.js` | Guarda en el navegador (modo de prueba) |
| `js/datos-en-linea.js`, `js/ingreso.js` | Datos compartidos e inicio de sesión |
| `firestore.rules` | Permisos de cada rol en la base |
| `js/excel.js` | Arma el libro de Excel |
| `js/app.js` | Pantallas y botones |
| `js/ejemplo.js` | Datos inventados para probar |
| `vendor/` | ExcelJS 4.4.0 (MIT), Firebase 13.5.1 (Apache 2.0, armado desde `firebase-entrada.txt` con esbuild) y letra Figtree (OFL) |

## Poner en línea

1. En Firebase: Firestore en modo de producción, y Authentication con correo y contraseña.
2. Publicar el contenido de `firestore.rules` en Firestore, pestaña Reglas. **Antes** de abrir la página.
3. Pegar `firebaseConfig` en `js/configuracion.js`. Esos valores no son secretos.
4. Crear la primera cuenta **antes de publicar**, abriendo el archivo que genera `node armar-un-archivo.js --en-linea`. Queda como quien administra; después nadie más puede hacerlo. Las demás personas se agregan desde Datos.
5. Publicar la página.

Cada equipo guarda una copia y al abrir lee solo lo modificado, para no gastar las 50.000 lecturas diarias del plan gratis. Los registros nunca se borran, solo se anulan: esa lectura parcial depende de eso. El plan gratis no incluye respaldos automáticos.

## Reglas acordadas

Una persona administra y el resto vende. Hasta 10 productos distintos por venta, por un límite de las reglas de Firebase. Solo precio de venta, sin costos. Stock por cantidad. Crédito con abonos y fecha límite. Pago en efectivo o transferencia. Se parte sin las deudas del cuaderno.

Supuestos por confirmar: los abonos pagan primero la compra más antigua, y se permite vender más que el stock anotado, con aviso.
