/* La restauración de adelantos fue de una sola vez (apps-script/adelantos_restaurar.js). Lo que queda solo mira su marca
   y nunca escribe: con la marca no toca nada; sin ella no toca la hoja ni pone la marca, y lo deja dicho en el registro.
   Con dobles y sin red: primero el archivo solo, con un mundo donde todo lo que escribe queda anotado; después el Apps
   Script entero entrando por getConfig, como lo hace la app al abrir.
   node .github/adelantos-una-vez.js [carpeta] */
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.resolve(process.argv[2] || '.'), ARCHIVO = path.join(RAIZ, 'apps-script', 'adelantos_restaurar.js');
const MARCA = 'ADELANTOS_RESTAURADOS_20261101';
let fallo = 0, bien = 0; const ok = (c, m) => { if (c) { bien++; console.log('✓ ' + m); } else { fallo = 1; console.log('::error::' + m); } };
process.exitCode = 1;   // si algo se queda colgado antes del final, la revisión falla
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b), copia = x => JSON.parse(JSON.stringify(x));
const texto = fs.readFileSync(ARCHIVO, 'utf8');

/* 1. El archivo solo: cualquier escritura (propiedad, hoja, candado, guardado, caché) queda anotada en «toco» */
function solo(props) {
  const w = { props: Object.assign({}, props), toco: [], dijo: [] }, anota = que => (...a) => { w.toco.push(que); throw new Error('no debía llamar a ' + que); };
  const cx = vm.createContext({
    console: { log() {}, warn(m) { w.dijo.push(String(m)); }, error(m) { w.dijo.push(String(m)); } }, Logger: { log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in w.props ? w.props[k] : null), setProperty: anota('setProperty'), deleteProperty: anota('deleteProperty'), setProperties: anota('setProperties') }) },
    SpreadsheetApp: { openById: anota('SpreadsheetApp'), getActive: anota('SpreadsheetApp'), getActiveSpreadsheet: anota('SpreadsheetApp'), flush: anota('SpreadsheetApp') },
    LockService: { getScriptLock: anota('LockService') }, CacheService: { getScriptCache: anota('CacheService') },
    saveConfigPlano_: anota('saveConfigPlano_'), saveConfig: anota('saveConfig'), cacheBump_: anota('cacheBump_'), SPREADSHEET_ID: 'hoja-de-prueba'
  });
  vm.runInContext(texto, cx, { filename: 'adelantos_restaurar.js' });
  w.cx = cx; return w;
}
const sinCaer = f => cx => { try { return f(cx); } catch (e) { return { cayo: String(e && e.message || e) }; } };   // una escritura anotada corta la llamada: se cuenta como falla, no tumba la revisión
for (const [como, llama] of [['desde getConfig', sinCaer(cx => cx.adelantosRestaurar_(false))], ['a mano', sinCaer(cx => cx.adelantosRestaurar())]]) {
  let w = solo({ [MARCA]: '2026-11-01T00:00:00.000Z', otra: 'x' }), antes = copia(w.props), r = llama(w.cx);
  ok(r && r.ok === true && r.ya === true && !w.toco.length && igual(w.props, antes) && !w.dijo.length, 'con la marca puesta, ' + como + ': no hace nada (no abre la hoja, no guarda, no cambia propiedades)');
  w = solo({ otra: 'x' }); antes = copia(w.props); r = llama(w.cx);
  ok(r && r.ok === false && r.falta === true && !r.ya, 'sin la marca, ' + como + ': no se da por hecha');
  ok(!w.toco.length && igual(w.props, antes) && !(MARCA in w.props), 'sin la marca, ' + como + ': no toca la hoja, no guarda y no pone la marca');
  ok(w.dijo.length === 1 && /a mano/.test(w.dijo[0]) && w.dijo[0].indexOf(MARCA) >= 0, 'sin la marca, ' + como + ': deja dicho en el registro que falta restaurar a mano');
}

/* 2. El archivo es solo código: sin listas de datos, correos ni nada que guarde */
ok(!/@/.test(texto) && !/\[\s*\{/.test(texto), 'el archivo no trae listas de datos ni correos');
ok(!/setProperty|saveConfig|SpreadsheetApp|LockService|appendRow|setValue/.test(texto), 'el archivo no nombra nada que escriba');
ok(texto.indexOf("'" + MARCA + "'") >= 0 && /function adelantosRestaurar\(/.test(texto) && /function adelantosRestaurar_\(/.test(texto), 'la marca y las dos funciones conservan su nombre');

/* 3. El Apps Script entero, entrando por getConfig como al abrir la app (el mundo de mentira de permisos-equipo.js) */
const { mundo } = require('./permisos-equipo.js');
const ADELANTOS = [{ id: 'a1', vendorEmail: 'ana@prueba.test', monto: 100, cobroSemanal: 10, status: 'activo' }];
const conAdelantos = () => mundo().cfg.concat([['adelantos', JSON.stringify(ADELANTOS)]]);
const corre = w => { const dijo = [], c = w.cx.console, de = c.error; c.error = m => dijo.push(String(m)); try { w.cx.getConfig({}); w.cx.getConfig({ slim: true }); } finally { c.error = de; } return dijo; };
{
  const base = mundo({ cfg: conAdelantos() }); corre(base);                       // con la marca: lo que getConfig deja por sí solo
  const w = mundo({ cfg: conAdelantos() }); delete w.props[MARCA]; const dijo = corre(w);
  ok(igual(w.cfg, base.cfg) && igual(w.hojas, base.hojas), 'sin la marca, abrir la app deja Config y las demás hojas igual que con la marca');
  ok(igual(JSON.parse(Object.fromEntries(w.cfg).adelantos), ADELANTOS), 'sin la marca, la celda de adelantos queda como estaba');
  const sinMarca = Object.assign({}, base.props); delete sinMarca[MARCA];
  ok(!(MARCA in w.props) && igual(w.props, sinMarca), 'sin la marca, abrir la app no la pone ni deja otra propiedad');
  ok(dijo.filter(m => m.indexOf(MARCA) >= 0).length === 2, 'sin la marca, cada apertura lo deja dicho en el registro');
  ok(igual(JSON.parse(Object.fromEntries(base.cfg).adelantos), ADELANTOS) && base.props[MARCA] === '1', 'con la marca, abrir la app deja la celda de adelantos y la marca como estaban');
}

console.log(fallo ? '\nFALLA' : '\nOK · ' + bien + ' comprobaciones');
process.exitCode = fallo;
