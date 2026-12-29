/* El aviso de una reseña nueva (apps-script/avisoresena.js): del aviso solo se toma qué reseña mirar y lo que se guarda se lee
   de Hospitable. Con los mismos dobles de permisos-equipo.js: entra por route(), con un Hospitable de mentira y sin red.
   node .github/aviso-resena.js [carpeta de Epi] */
const { mundo } = require('./permisos-equipo.js');
let fallo = 0, n = 0; const ok = (c, m) => { if (c) { n++; console.log('✓ ' + m); } else { fallo = 1; console.log('::error::' + m); } };
const HOY = new Date().toISOString().slice(0, 10);
const RV = (id, mas) => Object.assign({ id, platform: 'airbnb', public: { rating: 5, review: 'Muy "limpio" & lindo' }, private: { detailed_ratings: [{ type: 'cleanliness', rating: 5 }] }, reviewed_at: HOY + 'T10:00:00Z' }, mas);
const RESERVA = (id, rv) => ({ id, arrival_date: HOY, platform: 'airbnb', guest: { first_name: 'Huésped' }, properties: [{ id: 'prop-0001', name: 'Casa 1' }], review: rv });
function M(api) {
  const w = mundo(); w.urls = []; w.logs = []; w.hojas.Reviews = [w.cx.RV_COLS.slice()]; w.props.HOSPITABLE_TOKEN = 'llave-de-prueba'; w.cx.console.log = w.cx.console.error = x => w.logs.push(String(x));
  const base = 'https://public.api.hospitable.com/v2/', otro = w.cx.UrlFetchApp.fetch;
  w.cx.UrlFetchApp.fetch = (u, p) => { if (!u.startsWith(base)) return otro(u, p); const q = u.slice(base.length); w.urls.push(q); const r = (api || (() => null))(q); return { getResponseCode: () => (r ? 200 : 404), getContentText: () => JSON.stringify(r || { message: 'no' }) }; };
  w.avisa = p => w.pide('', p); w.filas = () => (w.hojas.Reviews || []).slice(1).filter(f => f[0]); return w;
}
const API = q => q.startsWith('reservations/reserva-1?') ? { data: RESERVA('reserva-1', RV('resena-1')) }
  : q.startsWith('properties/prop-0001/reviews?') ? { data: [RV('resena-9'), RV('resena-2', { reservation: { id: 'reserva-2', arrival_date: HOY }, property: { id: 'prop-0001', name: 'Casa 1' }, guest: { first_name: 'Huésped' } })] }
  : q.startsWith('properties?') ? { data: [{ id: 'prop-0001', name: 'Casa 1' }], meta: { last_page: 1 } }
  : q.startsWith('reservations?') ? { data: [RESERVA('reserva-3', RV('resena-3'))], meta: { last_page: 1 } } : null;
const AVISO = (review, reserva, propiedad, mas) => ({ id: 'aviso-1', action: 'review.created', data: Object.assign({ id: review, platform: 'airbnb', public: { rating: 1, review: 'TEXTO DEL AVISO' }, reservation: reserva && { id: reserva }, property: propiedad && { id: propiedad, name: 'OTRA CASA' } }, mas) });
const suya = w => JSON.stringify(w.filas());

let w = M(API), r = w.avisa(AVISO('resena-1', 'reserva-1', 'prop-0001'));
ok(r.ok && r.saved && w.filas().length === 1 && w.filas()[0][0] === 'h_resena-1' && suya(w).includes('Casa 1') && suya(w).includes('Muy \\"limpio\\" & lindo') && w.urls.length === 1, 'una reseña nueva entra al instante, leída por su reserva');
ok(!/TEXTO DEL AVISO|OTRA CASA/.test(suya(w)), 'lo guardado es lo que dice Hospitable, no lo que dice el aviso');
r = w.avisa(AVISO('resena-1', 'reserva-1', 'prop-0001')); ok(r.ok && w.urls.length === 1 && w.filas().length === 1, 'el mismo aviso repetido no vuelve a leer ni se guarda dos veces');
w = M(API); r = w.avisa(AVISO('resena-2', '', 'prop-0001')); ok(r.saved && w.filas().length === 1 && w.filas()[0][0] === 'h_resena-2' && suya(w).includes('Casa 1') && w.urls.length === 1, 'sin su reserva, se busca entre las de su propiedad, y solo esa');
w = M(API); r = w.avisa(AVISO('resena-3')); ok(r.saved && w.filas()[0][0] === 'h_resena-3' && w.urls.length === 2, 'sin reserva ni propiedad, sale de las reservas recientes');
w = M(API); r = w.avisa({ action: 'review.created', review: RV('resena-1', { reservation: { data: { id: 'reserva-1' } } }) }); ok(r.saved && w.filas().length === 1, 'también con la forma «review» y «data» por dentro');

w = M(q => (q.startsWith('properties?') ? API(q) : null)); r = w.avisa(AVISO('resena-x', 'reserva-x', 'prop-0001')); ok(r.ok && !r.saved && !w.filas().length, 'una que Hospitable no tiene no se guarda');
w = M(API); w.avisa(AVISO('../reservas?x=1', '../../otra', 'a/b')); w.avisa(AVISO({ x: 1 }, [1], 'corto')); w.avisa({ action: 'review.created' }); w.avisa({ action: 'review.created', data: 'x' }); ok(!w.urls.length && !w.filas().length, 'sin un identificador bien escrito no se pregunta nada');
w = M(API); r = w.avisa({ action: 'reservation.created', data: { id: 'reserva-1' } }); ok(r.ok && !w.urls.length && !w.filas().length, 'los demás avisos se ignoran');
w = M(q => (q.startsWith('properties?') ? API(q) : null)); for (let i = 0; i < 60; i++) w.avisa(AVISO('resena-x' + i, 'reserva-x' + i, 'prop-0001'));
ok(w.urls.filter(u => u.startsWith('reservations/')).length === w.cx.RVA_HORA_ && w.urls.filter(u => u.startsWith('reservations?')).length === w.cx.RVA_RECIENTES_HORA_, 'muchos avisos seguidos: ' + w.cx.RVA_HORA_ + ' por hora, y ' + w.cx.RVA_RECIENTES_HORA_ + ' recorren las recientes');
w = M(() => { throw new Error('sin red'); }); r = w.avisa(AVISO('resena-1', 'reserva-1')); ok(r.ok && !r.saved && !w.filas().length, 'si Hospitable no responde, el aviso contesta bien y no guarda nada');
w = M(API); w.avisa(AVISO('resena-1', 'reserva-1')); ok(w.logs.length && !/TEXTO|Huésped|limpio|resena-1|llave/.test(w.logs.join()), 'el registro dice qué pasó, sin nombres ni textos');

w = M(API); w.avisa(AVISO('resena-1', 'reserva-1')); w.avisa(AVISO('resena-2', '', 'prop-0001')); ok(w.filas().length === 2, 'una reseña nueva no quita las que había');
let con = []; const lock = w.cx.LockService.getScriptLock(), ws = w.cx.rvWriteSheet_; w.cx.rvWriteSheet_ = l => { con.push(lock.hasLock()); return ws(l); };
w.cx.rvUpsertSheet_([]); w.cx.saveReviews_(w.cx.rvReadSheet_(true)); ok(con.join() === 'true,true' && !lock.hasLock(), 'la hoja se escribe de uno en uno y el turno se suelta');
lock.waitLock(); w.cx.rvUpsertSheet_([]); ok(lock.hasLock(), 'y no suelta el turno de quien lo llamó');
console.log(fallo ? 'Falló.' : n + ' comprobaciones en verde.'); process.exit(fallo);
