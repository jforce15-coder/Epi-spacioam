/* Epi abre liviano (27-nov-2026): Recharts, html2canvas y jsPDF (~650 KB) se bajaban antes de la primera pantalla y
   cada librería esperaba a la anterior. Este check no deja volver atrás:
   1. El arranque de index.html (run([...])) no incluye Recharts, PropTypes, html2canvas ni jsPDF.
   2. app.jsx no saca las piezas de window.Recharts al arrancar: cada <ResponsiveContainer> va dentro de <ConGraficas>.
   3. Quien usa window.html2canvas o jsPDF los pide antes: EpiLibs.cargar("html2canvas") / EpiLibs.cargar("jspdf").
   Uso: node .github/carga-perezosa.js [carpeta] */
const fs = require('fs'), path = require('path');
const raiz = path.resolve(process.argv[2] || '.');
const fallas = [];
const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const arranque = (html.match(/run\(\[([\s\S]*?)\],function\(\)/) || [])[1];
if (!arranque) fallas.push('index.html: no encuentro el arranque run([...]) del cargador.');
else for (const k of ['recharts', 'propTypes', 'html2canvas', 'jspdf'])
  if (new RegExp('step\\("' + k + '"').test(arranque)) fallas.push('index.html baja ' + k + ' al arrancar: quítalo de run([...]); se pide con EpiLibs.cargar cuando se usa.');
if (!/window\.EpiLibs\s*=/.test(html)) fallas.push('index.html no define window.EpiLibs.');
const app = fs.readFileSync(path.join(raiz, 'app.jsx'), 'utf8');
if (/const\s*\{[^}]*\}\s*=\s*\(?\s*window\.Recharts/.test(app)) fallas.push('app.jsx toma las piezas de window.Recharts al arrancar: usa rechartsAsignar() y <ConGraficas>.');
const graficas = (app.match(/<ResponsiveContainer\b/g) || []).length, envueltas = (app.match(/<ConGraficas\b[^>]*>\{function\(\)\{ return \(\s*<ResponsiveContainer\b/g) || []).length;
if (graficas !== envueltas) fallas.push('app.jsx: ' + (graficas - envueltas) + ' gráfica(s) fuera de <ConGraficas alto={…}>{function(){ return (<ResponsiveContainer …>…); }}</ConGraficas>.');
if (/window\.html2canvas\s*\(/.test(app) && !app.includes('EpiLibs.cargar("html2canvas")')) fallas.push('app.jsx usa html2canvas sin pedirlo: await window.EpiLibs.cargar("html2canvas").');
if (/window\.jspdf|window\.jsPDF/.test(app) && !app.includes('EpiLibs.cargar("jspdf")')) fallas.push('app.jsx usa jsPDF sin pedirlo: window.EpiLibs.cargar("jspdf").');
if (fallas.length) { console.error('Carga de Epi:\n- ' + fallas.join('\n- ')); process.exit(1); }
console.log('OK: Epi arranca sin gráficas, imagen ni PDF; ' + graficas + ' gráficas esperan a Recharts con su lugar guardado.');
