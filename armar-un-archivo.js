// Junta todo en un solo HTML que se abre con doble clic.
// Uso: node armar-un-archivo.js [--en-linea] [destino]
// Sin --en-linea sale la versión de prueba, que guarda solo en el navegador.
const fs = require('fs'), path = require('path');
const enLinea = process.argv.includes('--en-linea'), destino = process.argv.slice(2).find(a => a !== '--en-linea');
const leer = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const letra = 'data:font/woff2;base64,' + fs.readFileSync(path.join(__dirname, 'vendor/figtree.woff2')).toString('base64');
const guion = f => '<script>' + leer(f).replace(/<\/script/gi, '<\\/script') + '</script>';
const html = leer('index.html')
  .replace(/<!-- Se ve solo[\s\S]*?<\/div>\n/, '')
  .replace("script-src 'self'", "script-src 'unsafe-inline'").replace("font-src 'self'", 'font-src data:')
  .replace('<link rel="stylesheet" href="css/estilo.css">', () => '<style>' + leer('css/estilo.css').replace('../vendor/figtree.woff2', letra) + '</style>')
  .replace('<script src="js/configuracion.js"></script>', () => enLinea ? guion('js/configuracion.js') + '\n' + guion('vendor/firebase.js') : '<script>window.FIREBASE = null;</script>')
  .replace(/<script src="([^"]+)"><\/script>/g, (_, f) => (f === 'js/excel.js' ? guion('vendor/exceljs.min.js') + '\n' : '') + guion(f));
fs.writeFileSync(destino || path.join(__dirname, enLinea ? 'inventario-ventas-en-linea.html' : 'inventario-ventas.html'), html);
