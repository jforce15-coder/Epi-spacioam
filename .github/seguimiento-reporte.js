/* El seguimiento de un reporte (estado del daño, urgencia, mantenimiento programado…) se guarda y no se pierde con un
   guardado parcial (Epi como Oscar, paso 1 · T0; 18-dic-2026). Uso: node .github/seguimiento-reporte.js apps-script */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(process.argv[2] || 'apps-script', 'Código.js'), 'utf8');
const a = src.indexOf('var SEGUIMIENTO_KEYS'), b = src.indexOf('function seguimientoUnir_'), c = src.indexOf('\n}\n', b);
if (a < 0 || b < 0) { console.error('::error::falta SEGUIMIENTO_KEYS o seguimientoUnir_ en Código.js'); process.exit(1); }
const unir = new Function(src.slice(a, src.indexOf('var SEG_COL_')) + src.slice(b, c + 3) + '; return seguimientoUnir_;')();
let fallo = 0;
const t = (n, x, y) => { const ok = JSON.stringify(x) === JSON.stringify(y); console.log((ok ? '✓ ' : '::error::') + n); if (!ok) { console.log('  dio ' + JSON.stringify(x)); fallo = 1; } };
t('un daño nuevo guarda su estado', unir({ id: 1, dmgStatus: 'proceso' }, null), { dmgStatus: 'proceso' });
t('un guardado sin el estado conserva lo guardado', unir({ id: 1 }, { dmgStatus: 'resuelto', urgencia: 'alta' }), { dmgStatus: 'resuelto', urgencia: 'alta' });
t('cambiar el estado no borra la urgencia', unir({ id: 1, dmgStatus: 'resuelto' }, { dmgStatus: 'pendiente', urgencia: 'alta' }), { dmgStatus: 'resuelto', urgencia: 'alta' });
t('null borra', unir({ id: 1, urgencia: null }, { urgencia: 'alta' }), null);
t('lo que no es seguimiento no entra', unir({ id: 1, propiedad: 'X' }, null), null);
if (!/getRange\(startRow, SEG_COL_, n, 1\)/.test(src)) { console.error('::error::el modo light debe leer la columna de seguimiento'); fallo = 1; } else console.log('✓ el modo light lee el seguimiento');
process.exit(fallo);
