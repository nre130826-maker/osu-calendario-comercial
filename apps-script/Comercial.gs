
// OSU · Calendario comercial
// Apps Script APARTE del de producción. Lee la programación de producción (OP_Asignaciones)
// del mismo Google Sheet y SOLO puede escribir en la hoja OP_Reservas (cupos apartados por los asesores).
// Nunca modifica OP_Asignaciones, pedidos ni condiciones: el asesor no puede cambiar la programación.
//
// Publicar: Implementar > Nueva implementación > Aplicación web
//   Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario.
// Antes, correr una vez setupComercial() (crea la hoja OP_Reservas).
// Es PÚBLICO (sin clave): cualquiera con el enlace ve la programación y aparta cupos,
// pero este script no tiene ninguna acción para editar la programación de producción.

const SPREADSHEET_ID = '17pV5cqHREo_J_zFbp8w14uIy2U8mHOyndpokZl1Uk1A';
const TZ = 'America/Bogota';

const AREAS = {
  salas: { nombre: 'Salas', hojaPedidos: 'solicitudpedid' },
  colchones: { nombre: 'Colchones', hojaPedidos: 'Osu-colchones' },
  basecamas: { nombre: 'Base camas', hojaPedidos: 'Osu Base camas' },
  espumas: { nombre: 'Espumas', hojaPedidos: 'Osu espumas' },
};
const RESERVAS = 'OP_Reservas';
const RESERVAS_HEAD = ['IDReserva', 'Area', 'Fecha', 'Categoria', 'Cantidad', 'PuntosUnit', 'PuntosTotal', 'Asesor', 'Cliente', 'IDpedido', 'Nota', 'Estado', 'Creada', 'Actualizado', 'CerradaPor'];
const MAX_DIAS_RANGO = 62;

// ───────────────────────── Setup (correr 1 vez) ─────────────────────────
function setupComercial() {
  if (!ss_().getSheetByName('OP_Asignaciones')) throw new Error('No existe OP_Asignaciones: primero corre setup() en el Apps Script de producción.');
  hojaReservas_();
  return 'Listo. Hoja OP_Reservas creada. Ahora implementa como Aplicación web.';
}

// ───────────────────────── Web App ─────────────────────────
function doGet(e) { return handle_(e.parameter || {}); }
function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents || '{}'); } catch (err) { return json_({ ok: false, error: 'JSON inválido' }); }
  return handle_(body);
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function handle_(p) {
  try {
    // Sin clave a propósito: solo existen estas tres acciones (ver, apartar y liberar cupos propios).
    switch (p.action) {
      case 'calendario': return json_({ ok: true, data: calendario_(p) });
      case 'reservar':
      case 'cancelarReserva': {
        const lock = LockService.getScriptLock(); lock.waitLock(20000);
        try {
          if (p.action === 'reservar') reservar_(p); else cancelarReserva_(p);
          SpreadsheetApp.flush();
        } finally { lock.releaseLock(); }
        return json_({ ok: true, data: calendario_(p) });
      }
      default: return json_({ ok: false, error: 'Acción no permitida (' + p.action + ')' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

// ───────────────────────── Utilidades ─────────────────────────
function ss_() { return SpreadsheetApp.openById(SPREADSHEET_ID); }
function norm_(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); }
function r1_(n) { return Math.round(n * 100) / 100; }
function hoy_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function table_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) return { sh: null, head: [], rows: [] };
  const v = sh.getDataRange().getValues();
  return { sh: sh, head: v[0] || [], rows: v.slice(1) };
}
function col_(head, prefix) {
  const n = norm_(prefix);
  for (let i = 0; i < head.length; i++) if (norm_(head[i]) === n) return i;
  for (let i = 0; i < head.length; i++) if (norm_(head[i]).indexOf(n) === 0) return i;
  return -1;
}
function objs_(name) {
  const t = table_(name);
  return t.rows.filter(r => r.join('') !== '').map(r => { const o = {}; t.head.forEach((h, i) => o[h] = r[i]); return o; });
}
function fmtDate_(d) {
  if (!d) return '';
  if (Object.prototype.toString.call(d) === '[object Date]') return isNaN(d) ? '' : Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
  const m = String(d).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // m/d/yyyy de AppSheet
  if (m) return m[3] + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
  return String(d).slice(0, 10);
}
function isoDate_(iso) { const p = String(iso).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function isoDe_(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function validaFecha_(iso) { return /^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) && !isNaN(isoDate_(iso)); }
/** Entrega proveedor a cliente = día de producción + 1 (si cae domingo, pasa a lunes). Igual que en producción. */
function entregaCliente_(fecha) {
  const d = isoDate_(fecha); d.setDate(d.getDate() + 1);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  return isoDe_(d);
}
function getConfig_() {
  const o = {};
  objs_('OP_Config').forEach(r => o[String(r.Clave).trim()] = r.Valor);
  return o;
}
function capacidad_(area) {
  const r = objs_('OP_Areas').find(x => x.Area === area) || {};
  const op = Number(r.Operarios) || 0, meta = Number(r.MetaDiaPuntos) || 0, fija = Number(r.CapacidadFija) || 0;
  return { diaria: fija > 0 ? fija : op * meta };
}
function categorias_(area) {
  return objs_('OP_Categorias').filter(r => r.Area === area)
    .sort((a, b) => (a.Orden || 0) - (b.Orden || 0))
    .map(r => ({ nombre: String(r.Categoria), puntos: Number(r.Puntos) || 0, maxDia: Number(r.MaxDia) || 0 }));
}
function hojaReservas_() {
  const ss = ss_();
  let sh = ss.getSheetByName(RESERVAS);
  if (sh) return sh;
  sh = ss.insertSheet(RESERVAS);
  sh.getRange(1, 1, 1, RESERVAS_HEAD.length).setValues([RESERVAS_HEAD]).setFontWeight('bold').setBackground('#1f3a5f').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  return sh;
}
/** Vendedor y fecha de entrega pactada de cada pedido del área (para mostrarlos al asesor). */
function infoPedidos_(area) {
  const t = table_(AREAS[area].hojaPedidos), out = {};
  const ci = col_(t.head, 'IDpedido'), cv = col_(t.head, 'Vendedor'), ce = col_(t.head, area === 'colchones' ? 'Fecha de entrega cliente' : 'Fecha de entrega');
  t.rows.forEach(r => {
    const id = String(r[ci] || '').trim().replace(/^0+(?=\d)/, '');
    if (id) out[id] = { vendedor: cv >= 0 ? String(r[cv] || '').trim() : '', fechaEntrega: ce >= 0 ? fmtDate_(r[ce]) : '' };
  });
  return out;
}

// ───────────────────────── Lectura ─────────────────────────
function asignaciones_() {
  return objs_('OP_Asignaciones').map(r => ({
    area: String(r.Area || ''), idPedido: String(r.IDpedido || '').trim(), cliente: String(r.Cliente || ''),
    producto: String(r.Producto || ''), descripcion: String(r.Descripcion || ''), cantidad: Number(r.Cantidad) || 0,
    categoria: String(r.Categoria || ''), puntosTotal: Number(r.PuntosTotal) || 0, fecha: fmtDate_(r.Fecha),
    fechaEntregaPedido: fmtDate_(r.FechaEntrega), estado: String(r.Estado || 'Programado'),
  })).filter(a => AREAS[a.area] && a.fecha);
}
/**
 * Reservas con su situación:
 *  Activa   = aparta cupo (cuenta en la capacidad del día)
 *  Usada    = producción ya programó ese pedido en el área, o la marcó como usada
 *  Liberada = la canceló el asesor o producción
 *  Vencida  = el día ya pasó sin usarse
 */
function reservas_(asig) {
  const prog = {}; asig.forEach(a => prog[a.area + '|' + a.idPedido] = true);
  const hoy = hoy_();
  return objs_(RESERVAS).map(r => {
    const x = {
      id: String(r.IDReserva), area: String(r.Area || ''), fecha: fmtDate_(r.Fecha), categoria: String(r.Categoria || ''),
      cantidad: Number(r.Cantidad) || 0, puntosUnit: Number(r.PuntosUnit) || 0, puntosTotal: Number(r.PuntosTotal) || 0,
      asesor: String(r.Asesor || ''), cliente: String(r.Cliente || ''), idPedido: String(r.IDpedido || '').trim(), nota: String(r.Nota || ''),
      estado: String(r.Estado || 'Activa'), creada: fmtDate_(r.Creada),
    };
    if (x.estado === 'Activa' && x.idPedido && prog[x.area + '|' + x.idPedido]) x.estado = 'Usada';
    if (x.estado === 'Activa' && x.fecha < hoy) x.estado = 'Vencida';
    x.entregaCliente = x.fecha ? entregaCliente_(x.fecha) : '';
    return x;
  }).filter(x => AREAS[x.area] && x.fecha);
}

/** p: { desde, hasta } (yyyy-mm-dd). Devuelve las tres áreas con su carga por día. */
function calendario_(p) {
  let desde = validaFecha_(p.desde) ? p.desde : hoy_();
  let hasta = validaFecha_(p.hasta) ? p.hasta : isoDe_(new Date(isoDate_(desde).getTime() + 6 * 864e5));
  if ((isoDate_(hasta) - isoDate_(desde)) / 864e5 > MAX_DIAS_RANGO) hasta = isoDe_(new Date(isoDate_(desde).getTime() + MAX_DIAS_RANGO * 864e5));
  const asig = asignaciones_();
  const res = reservas_(asig);
  const areas = Object.keys(AREAS).map(area => {
    const info = infoPedidos_(area);
    const items = asig.filter(a => a.area === area && a.fecha >= desde && a.fecha <= hasta).map(a => {
      const i = info[a.idPedido] || {};
      return {
        idPedido: a.idPedido, cliente: a.cliente, producto: a.producto, descripcion: a.descripcion, cantidad: a.cantidad,
        categoria: a.categoria, puntos: r1_(a.puntosTotal), fecha: a.fecha, entregaCliente: entregaCliente_(a.fecha),
        fechaPactada: i.fechaEntrega || a.fechaEntregaPedido, vendedor: i.vendedor || '', terminado: a.estado === 'Terminado',
      };
    }).sort((x, y) => x.fecha.localeCompare(y.fecha) || String(x.idPedido).localeCompare(String(y.idPedido)));
    return {
      area: area, nombre: AREAS[area].nombre, capacidad: capacidad_(area).diaria, categorias: categorias_(area),
      items: items,
      reservas: res.filter(r => r.area === area && r.fecha >= desde && r.fecha <= hasta),
    };
  });
  return { desde: desde, hasta: hasta, hoy: hoy_(), areas: areas, generado: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm') };
}

// ───────────────────────── Escritura (solo OP_Reservas) ─────────────────────────
/** p: { area, fecha, categoria, cantidad, asesor, cliente, idPedido?, nota? } */
function reservar_(p) {
  const area = String(p.area || '');
  if (!AREAS[area]) throw new Error('Área inválida');
  const fecha = String(p.fecha || '');
  if (!validaFecha_(fecha)) throw new Error('Fecha inválida');
  if (fecha <= hoy_()) throw new Error('Solo se puede apartar cupo desde mañana en adelante.');
  if (isoDate_(fecha).getDay() === 0) throw new Error('Los domingos no se produce.');
  const asesor = String(p.asesor || '').trim();
  if (!asesor) throw new Error('Escribe tu nombre de asesor en ⚙ antes de apartar cupos.');
  const cliente = String(p.cliente || '').trim();
  if (!cliente) throw new Error('Escribe el nombre del cliente.');
  const cat = categorias_(area).find(c => c.nombre === p.categoria);
  if (!cat) throw new Error('Elige el tipo de producto (categoría).');
  const cant = Math.floor(Number(p.cantidad) || 0);
  if (cant < 1 || cant > 50) throw new Error('Cantidad inválida.');
  const pts = r1_(cat.puntos * cant);

  // Capacidad del día: lo programado por producción + reservas activas + esta reserva
  const cap = capacidad_(area).diaria;
  const asig = asignaciones_();
  const activas = reservas_(asig).filter(r => r.area === area && r.fecha === fecha && r.estado === 'Activa');
  const delDia = asig.filter(a => a.area === area && a.fecha === fecha);
  const usado = delDia.reduce((s, a) => s + a.puntosTotal, 0) + activas.reduce((s, r) => s + r.puntosTotal, 0);
  if (cap > 0 && usado + pts > cap + 0.001) throw new Error('No hay cupo ese día: quedan ' + r1_(Math.max(0, cap - usado)) + ' pts y se necesitan ' + pts + '. Prueba otro día.');
  if (cat.maxDia > 0) {
    const n = delDia.filter(a => a.categoria === cat.nombre).reduce((s, a) => s + a.cantidad, 0) + activas.filter(r => r.categoria === cat.nombre).reduce((s, r) => s + r.cantidad, 0);
    if (n + cant > cat.maxDia) throw new Error('De "' + cat.nombre + '" se hacen máximo ' + cat.maxDia + ' por día y ya hay ' + n + ' ese día.');
  }
  const ahora = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss');
  const idPed = String(p.idPedido || '').trim().replace(/^0+(?=\d)/, '');
  hojaReservas_().appendRow(['RS-' + Utilities.getUuid().slice(0, 8), area, fecha, cat.nombre, cant, cat.puntos, pts, asesor, cliente,
    idPed, String(p.nota || '').slice(0, 300), 'Activa', ahora, ahora, '']);
}

/** p: { idReserva, asesor } — el asesor solo puede liberar sus propias reservas activas. */
function cancelarReserva_(p) {
  const t = table_(RESERVAS);
  if (!t.sh) throw new Error('No hay reservas.');
  const ci = col_(t.head, 'IDReserva'), ca = col_(t.head, 'Asesor'), ce = col_(t.head, 'Estado'), cu = col_(t.head, 'Actualizado'), cc = col_(t.head, 'CerradaPor');
  const i = t.rows.findIndex(r => String(r[ci]) === String(p.idReserva || ''));
  if (i < 0) throw new Error('Esa reserva ya no existe; recarga.');
  if (norm_(t.rows[i][ca]) !== norm_(p.asesor)) throw new Error('Solo quien apartó el cupo (' + t.rows[i][ca] + ') puede liberarlo.');
  if (String(t.rows[i][ce] || 'Activa') !== 'Activa') throw new Error('Esa reserva ya no está activa.');
  const fila = i + 2;
  t.sh.getRange(fila, ce + 1).setValue('Liberada');
  t.sh.getRange(fila, cu + 1).setValue(Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'));
  t.sh.getRange(fila, cc + 1).setValue('Asesor: ' + String(p.asesor || '').trim());
}
