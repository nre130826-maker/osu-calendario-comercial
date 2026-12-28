/* OSU · Calendario comercial — front-end (GitHub Pages).
 * Muestra en vivo la programación de producción (solo lectura) y deja al asesor apartar cupos.
 * Habla con el Apps Script "OSU Calendario comercial" (distinto del de producción).
 * Sin URL configurada funciona en modo demo (localStorage).
 */
(function () {
  'use strict';

  const APP_VERSION = '2026-12-28b'; // debe coincidir con ?v= de index.html
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const DCORTO = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const AREA_N = { salas: 'Salas', colchones: 'Colchones', basecamas: 'Base camas', espumas: 'Espumas' };

  const ls = {
    get: (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin storage */ } },
  };
  // ▼▼ Pega aquí la URL /exec del Apps Script comercial antes de subir a GitHub. Vacía = modo demo. ▼▼
  const API_URL = 'https://script.google.com/macros/s/AKfycbz1xlK7QCydsDhMC5uKPcPq3J24RA9AZ4D-mERG1SQ6BGmlM5Yye5RFPwYTa5bmQJYJVw/exec';
  const params = new URLSearchParams(location.search);
  const cfg = { url: params.get('api') || API_URL, user: ls.get('osuc_user') };
  const isDemo = () => !cfg.url;
  const state = { area: params.get('area') || ls.get('osuc_area') || 'salas', week: monday(new Date()), data: null, busy: false };
  $('#appVer').textContent = '· Página versión ' + APP_VERSION;

  // ───────── Fechas ─────────
  function monday(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function parseISO(s) { const p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  const fmt = (s) => { if (!s) return '—'; const d = parseISO(s); return DCORTO[d.getDay()] + ' ' + d.getDate() + ' ' + MESES[d.getMonth()]; };
  const weekDates = () => DIAS.map((_, i) => iso(addDays(state.week, i)));
  const hoy = () => (state.data && state.data.hoy) || iso(new Date());
  /** Entrega al cliente = producción + 1 día; domingo pasa a lunes (igual que producción). */
  function entregaCliente(f) { let d = addDays(parseISO(f), 1); if (d.getDay() === 0) d = addDays(d, 1); return iso(d); }
  /** Día de producción que alimenta una fecha de entrega: el día anterior; el lunes recibe lo del sábado. */
  function prodDe(entrega) { const d = parseISO(entrega); return iso(addDays(d, d.getDay() === 1 ? -2 : -1)); }

  // ───────── Utilidades ─────────
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r1 = (n) => Math.round(n * 100) / 100;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const esMio = (nombre) => !!cfg.user && !!nombre && norm(nombre) === norm(cfg.user);
  function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : ''); clearTimeout(toast._t); toast._t = setTimeout(() => (t.className = 'toast'), 3500); }
  function ask(title, text) {
    return new Promise((resolve) => {
      const d = $('#dlgAsk'); $('#askTitle').textContent = title; $('#askText').textContent = text; d.returnValue = '';
      d.addEventListener('close', () => resolve(d.returnValue === 'si'), { once: true }); d.showModal();
    });
  }

  // ───────── API ─────────
  // Se cargan 5 semanas (la anterior + 4) para que el buscador encuentre pedidos cercanos.
  const rango = () => ({ desde: iso(addDays(state.week, -7)), hasta: iso(addDays(state.week, 33)) });
  async function api(action, payload = {}) {
    const body = Object.assign({ action }, rango(), payload);
    if (isDemo()) return demoApi(body);
    let res;
    if (action === 'calendario') res = await fetch(cfg.url + '?' + new URLSearchParams(body).toString());
    else res = await fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error || 'Error del servidor');
    return j.data;
  }
  async function run(action, payload, okMsg) {
    if (state.busy) return 'Espera, hay otra operación en curso.';
    state.busy = true; document.body.classList.add('loading');
    try {
      state.data = await api(action, payload);
      render();
      if (okMsg) toast(okMsg);
      return '';
    } catch (e) {
      toast(e.message, true);
      if (!state.data) $('#days').innerHTML = '<p class="foot">No se pudo cargar la programación: ' + esc(e.message) + '</p>';
      return e.message || 'Error';
    } finally { state.busy = false; document.body.classList.remove('loading'); }
  }
  const load = () => run('calendario', {});

  // ───────── Modo demo (misma lógica que el Apps Script, en localStorage) ─────────
  function demoStore() { try { return JSON.parse(ls.get('osuc_demo') || '{}'); } catch (e) { return {}; } }
  function demoSave(s) { ls.set('osuc_demo', JSON.stringify(s)); }
  function demoItems(area) {
    // Programación ficticia estable: alrededor de la semana actual.
    const D = window.DEMO_COM[area], base = monday(new Date()), out = [];
    let n = 0;
    for (let w = -1; w <= 2; w++) for (let i = 0; i < 6; i++) {
      const f = iso(addDays(base, w * 7 + i));
      const cuantos = (i + w + 7) % 3 + (w > 0 ? 0 : 1);
      for (let k = 0; k < cuantos; k++) {
        const m = D.muestras[(i + k + w + 8) % D.muestras.length], cat = D.categorias.find((c) => c.nombre === m[0]);
        const id = String(5000 + (area === 'salas' ? 0 : area === 'colchones' ? 300 : 600) + (n++));
        const pact = iso(addDays(parseISO(f), (k + i) % 4)); // a veces la entrega pactada queda antes que la de producción
        out.push({ idPedido: id, cliente: m[3], producto: m[1], descripcion: '', cantidad: m[2], categoria: m[0], puntos: r1(cat.puntos * m[2]), fecha: f,
          entregaCliente: entregaCliente(f), fechaPactada: pact, vendedor: m[4], terminado: f < iso(new Date()) });
      }
    }
    return out;
  }
  function demoCalc(p) {
    const st = demoStore(), list = st.reservas || [], h = iso(new Date());
    const areas = Object.keys(AREA_N).map((area) => {
      const D = window.DEMO_COM[area], items = demoItems(area);
      const prog = new Set(items.map((x) => x.idPedido));
      const res = list.filter((r) => r.area === area).map((r) => {
        const x = Object.assign({}, r);
        if (x.estado === 'Activa' && x.idPedido && prog.has(x.idPedido)) x.estado = 'Usada';
        if (x.estado === 'Activa' && x.fecha < h) x.estado = 'Vencida';
        x.entregaCliente = entregaCliente(x.fecha);
        return x;
      });
      return { area, nombre: D.nombre, capacidad: D.capacidad, categorias: D.categorias,
        items: items.filter((x) => x.fecha >= p.desde && x.fecha <= p.hasta), reservas: res.filter((x) => x.fecha >= p.desde && x.fecha <= p.hasta), _todas: res, _items: items };
    });
    return { desde: p.desde, hasta: p.hasta, hoy: h, areas, generado: new Date().toLocaleString('es-CO') };
  }
  function demoApi(p) {
    const err = (m) => { throw new Error(m); };
    const st = demoStore(); st.reservas = st.reservas || [];
    if (p.action === 'reservar') {
      const full = demoCalc({ desde: '0000-00-00', hasta: '9999-99-99' }), A = full.areas.find((a) => a.area === p.area);
      if (!A) err('Área inválida');
      if (!p.fecha || p.fecha <= full.hoy) err('Solo se puede apartar cupo desde mañana en adelante.');
      if (parseISO(p.fecha).getDay() === 0) err('Los domingos no se produce.');
      if (!String(p.asesor || '').trim()) err('Escribe tu nombre de asesor en ⚙ antes de apartar cupos.');
      if (!String(p.cliente || '').trim()) err('Escribe el nombre del cliente.');
      const cat = A.categorias.find((c) => c.nombre === p.categoria); if (!cat) err('Elige el tipo de producto (categoría).');
      const cant = Math.floor(+p.cantidad || 0); if (cant < 1 || cant > 50) err('Cantidad inválida.');
      const u = uso(A, p.fecha, true), pts = r1(cat.puntos * cant);
      if (A.capacidad && u.prog + u.resv + pts > A.capacidad + 0.001) err('No hay cupo ese día: quedan ' + r1(Math.max(0, u.libre)) + ' pts y se necesitan ' + pts + '. Prueba otro día.');
      const n = cuentaCat(A, p.fecha, cat.nombre, true);
      if (cat.maxDia > 0 && n + cant > cat.maxDia) err('De "' + cat.nombre + '" se hacen máximo ' + cat.maxDia + ' por día y ya hay ' + n + ' ese día.');
      st.reservas.push({ id: 'RS-' + Math.random().toString(36).slice(2, 10), area: p.area, fecha: p.fecha, categoria: cat.nombre, cantidad: cant, puntosUnit: cat.puntos, puntosTotal: pts,
        asesor: String(p.asesor).trim(), cliente: String(p.cliente).trim(), idPedido: String(p.idPedido || '').trim().replace(/^0+(?=\d)/, ''), nota: String(p.nota || ''), estado: 'Activa', creada: iso(new Date()) });
      demoSave(st);
    } else if (p.action === 'cancelarReserva') {
      const r = st.reservas.find((x) => x.id === p.idReserva); if (!r) err('Esa reserva ya no existe; recarga.');
      if (norm(r.asesor) !== norm(p.asesor)) err('Solo quien apartó el cupo (' + r.asesor + ') puede liberarlo.');
      if (r.estado !== 'Activa') err('Esa reserva ya no está activa.');
      r.estado = 'Liberada'; demoSave(st);
    }
    const out = demoCalc(p); out.areas.forEach((a) => { delete a._todas; delete a._items; }); return out;
  }

  // ───────── Cálculos ─────────
  const areaObj = (k) => state.data && state.data.areas.find((a) => a.area === (k || state.area));
  const activas = (A, f) => A.reservas.filter((r) => r.fecha === f && r.estado === 'Activa');
  /** Carga de un día: programado por producción + cupos apartados activos. todos=true usa las listas completas del demo. */
  function uso(A, f, todos) {
    const items = (todos && A._items ? A._items : A.items).filter((x) => x.fecha === f);
    const res = (todos && A._todas ? A._todas : A.reservas).filter((r) => r.fecha === f && r.estado === 'Activa');
    const prog = r1(items.reduce((s, x) => s + (+x.puntos || 0), 0)), resv = r1(res.reduce((s, r) => s + (+r.puntosTotal || 0), 0));
    return { prog, resv, libre: r1((A.capacidad || 0) - prog - resv), items, res };
  }
  function cuentaCat(A, f, cat, todos) {
    const u = uso(A, f, todos);
    return u.items.filter((x) => x.categoria === cat).reduce((s, x) => s + x.cantidad, 0) + u.res.filter((r) => r.categoria === cat).reduce((s, r) => s + r.cantidad, 0);
  }
  /** ¿Cabe la reserva ese día? Devuelve '' si cabe, o el motivo. */
  function motivoNoCabe(A, f, cat, cant) {
    if (f <= hoy()) return 'ya pasó o es hoy';
    if (parseISO(f).getDay() === 0) return 'domingo';
    const u = uso(A, f), pts = r1(cat.puntos * cant);
    if (A.capacidad && pts > u.libre + 0.001) return 'quedan ' + Math.max(0, u.libre) + ' pts';
    const n = cuentaCat(A, f, cat.nombre);
    if (cat.maxDia > 0 && n + cant > cat.maxDia) return 'máx. ' + cat.maxDia + ' ' + cat.nombre + '/día (ya hay ' + n + ')';
    return '';
  }
  /** Días hábiles (lun–sáb) desde mañana hasta el final de lo cargado. */
  function diasFuturos() {
    const out = []; let d = addDays(parseISO(hoy()), 1);
    while (iso(d) <= state.data.hasta) { if (d.getDay() !== 0) out.push(iso(d)); d = addDays(d, 1); }
    return out;
  }

  // ───────── Render ─────────
  function render() {
    if (!state.data) return;
    $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.area === state.area));
    const wd = weekDates(), a = parseISO(wd[0]), b = parseISO(wd[5]);
    $('#weekLbl').textContent = 'Semana ' + a.getDate() + (a.getMonth() !== b.getMonth() ? ' ' + MESES[a.getMonth()] : '') + ' – ' + b.getDate() + ' ' + MESES[b.getMonth()] + ' ' + b.getFullYear();
    const badge = $('#modeBadge');
    badge.textContent = isDemo() ? 'MODO DEMO' : 'Conectado · ' + (state.data.generado || '');
    badge.className = 'badge' + (isDemo() ? ' demo' : '');
    $('#whoLbl').textContent = cfg.user ? 'Asesor: ' + cfg.user : 'Configura tu nombre en ⚙';
    // Áreas que el Apps Script aún no envía: no se pueden escoger para apartar cupo
    $$('#rArea option').forEach((o) => { o.disabled = !areaObj(o.value); });
    if ($('#rArea').selectedOptions[0] && $('#rArea').selectedOptions[0].disabled) { const ok = [...$('#rArea').options].find((o) => !o.disabled); if (ok) $('#rArea').value = ok.value; }
    const A = areaObj();
    $('#areaCap').textContent = A ? A.nombre + ': capacidad ' + (A.capacidad || 0) + ' pts/día' : '';
    renderDays(); renderBusqueda(); updateMias();
  }

  function itemHtml(x) {
    const tarde = x.fechaPactada && x.fechaPactada < x.entregaCliente;
    const mine = esMio(x.vendedor);
    return '<div class="it' + (mine ? ' mine' : '') + '" data-ped="' + esc(x.idPedido) + '">' +
      '<div class="t">' + esc(x.producto) + ' ×' + x.cantidad + '</div>' +
      '<div class="s">#' + esc(x.idPedido) + ' · ' + esc(x.cliente) + (x.vendedor ? ' · <i>' + esc(x.vendedor) + '</i>' : '') + '</div>' +
      '<div class="s">Producción: ' + fmt(x.fecha) + '</div>' +
      (tarde ? '<div class="late">⚠ Pactada con el cliente: ' + fmt(x.fechaPactada) + '</div>' : (x.fechaPactada ? '<div class="s">Pactada: ' + fmt(x.fechaPactada) + '</div>' : '')) +
      '<span class="tag' + (x.terminado ? ' done' : '') + '">' + (x.terminado ? '✓ Terminado' : 'Programado') + '</span></div>';
  }
  function resHtml(r) {
    const mine = esMio(r.asesor);
    return '<div class="it rs' + (mine ? ' mine' : '') + '" data-ped="' + esc(r.idPedido) + '">' +
      '<div class="t">Cupo apartado · ' + esc(r.categoria) + ' ×' + r.cantidad + '</div>' +
      '<div class="s">' + esc(r.cliente) + (r.idPedido ? ' · #' + esc(r.idPedido) : '') + ' · <i>' + esc(r.asesor) + '</i></div>' +
      '<div class="s">Producción: ' + fmt(r.fecha) + '</div>' +
      (r.nota ? '<div class="s">' + esc(r.nota) + '</div>' : '') +
      '<span class="tag">' + r1(r.puntosTotal) + ' pts</span>' +
      (mine ? ' <button type="button" data-lib="' + esc(r.id) + '">Liberar</button>' : '') + '</div>';
  }
  function renderDays() {
    const A = areaObj(), h = hoy(), solo = $('#soloMios').checked;
    if (!A) { $('#days').innerHTML = state.data ? '<p class="muted" style="padding:20px">Esta área aún no está disponible: falta actualizar el Apps Script comercial (Nueva versión).</p>' : ''; return; }
    $('#days').innerHTML = weekDates().map((ent, i) => {
      const f = prodDe(ent), u = uso(A, f), c = A.capacidad || 0;
      const pp = c ? Math.min(100, u.prog / c * 100) : 0, pr = c ? Math.max(0, Math.min(100 - pp, u.resv / c * 100)) : 0;
      let items = u.items.slice().sort((x, y) => String(x.idPedido).localeCompare(String(y.idPedido))), res = u.res;
      if (solo) { items = items.filter((x) => esMio(x.vendedor)); res = res.filter((r) => esMio(r.asesor)); }
      const futuro = f > h;
      const libreTxt = !c ? 'Sin capacidad configurada' : u.libre > 0.001 ? '<b class="ok">Libre ' + u.libre + ' pts</b>' : '<b class="full">Sin cupo</b>';
      return '<div class="day' + (ent === h ? ' today' : '') + (ent < h ? ' past' : '') + '">' +
        '<div class="day-h"><div class="p"><b>' + DIAS[i] + ' ' + parseISO(ent).getDate() + '</b><span>entregas al cliente</span></div>' +
        '<span class="e pr" title="Lo que se entrega este día se produce el día anterior (lo del lunes, el sábado)">Se produce: ' + fmt(f) + '</span></div>' +
        '<div class="cap"><div class="bar"><i class="p" style="width:' + pp + '%"></i><i class="r" style="width:' + pr + '%"></i></div>' +
        '<div class="capt"><span>' + u.prog + (u.resv ? ' + ' + u.resv + ' apart.' : '') + ' / ' + c + ' pts</span>' + libreTxt + '</div>' +
        (futuro && parseISO(f).getDay() !== 0 ? '<button type="button" class="capbtn" data-apartar="' + f + '"' + (c && u.libre <= 0.001 ? ' disabled title="Ese día ya no tiene cupo"' : '') + '>+ Apartar cupo para entregar este día</button>' : '') +
        '</div><div class="list">' + res.map(resHtml).join('') + items.map(itemHtml).join('') +
        (!res.length && !items.length ? '<div class="none">' + (solo ? 'Nada tuyo para entregar este día' : 'Nada para entregar este día') + '</div>' : '') + '</div></div>';
    }).join('');
    marcarBusqueda();
  }

  // ───────── Buscador (todas las áreas, 5 semanas cargadas) ─────────
  function hitsBusqueda() {
    const q = norm($('#q').value);
    if (!q) return [];
    const out = [];
    state.data.areas.forEach((A) => {
      A.items.forEach((x) => { if (norm([x.idPedido, x.cliente, x.producto, x.vendedor].join(' ')).includes(q)) out.push({ A, x, tipo: 'prog' }); });
      A.reservas.forEach((r) => { if (r.estado === 'Activa' && norm([r.idPedido, r.cliente, r.categoria, r.asesor].join(' ')).includes(q)) out.push({ A, x: r, tipo: 'res' }); });
    });
    return out.sort((a, b) => a.x.fecha.localeCompare(b.x.fecha));
  }
  function renderBusqueda() {
    const box = $('#qRes'), q = $('#q').value.trim();
    if (!q) { box.hidden = true; marcarBusqueda(); return; }
    const hits = hitsBusqueda();
    box.innerHTML = hits.length ? hits.slice(0, 60).map(({ A, x, tipo }) =>
      '<button type="button" data-go="' + A.area + '|' + x.entregaCliente + '"><span class="qa">' + esc(A.nombre) + '<br><span class="qd">Entrega ' + fmt(x.entregaCliente) + '</span></span>' +
      '<span><b>' + (tipo === 'res' ? 'Cupo apartado · ' + esc(x.categoria) : esc(x.producto)) + ' ×' + x.cantidad + '</b> · ' + (x.idPedido ? '#' + esc(x.idPedido) + ' · ' : '') + esc(x.cliente) +
      (tipo === 'prog' && x.terminado ? ' · ✓ Terminado' : '') + '</span>' +
      '<span class="qe">Entrega al cliente ' + fmt(x.entregaCliente) + ' · se produce ' + fmt(x.fecha) + '</span></button>').join('')
      : '<div class="none">“' + esc(q) + '” no está programado entre el ' + fmt(state.data.desde) + ' y el ' + fmt(state.data.hasta) + '. Si es un pedido nuevo, puede que producción aún no lo haya programado.</div>';
    box.hidden = document.activeElement !== $('#q') && !box.matches(':hover');
    marcarBusqueda();
  }
  function marcarBusqueda() {
    const q = norm($('#q').value);
    $$('#days .it').forEach((el) => { el.classList.remove('hit', 'dim'); });
    if (!q) return;
    $$('#days .it').forEach((el) => el.classList.add(norm(el.textContent).includes(q) ? 'hit' : 'dim'));
  }

  // ───────── Apartar cupo ─────────
  function llenarCats() {
    const A = areaObj($('#rArea').value), prev = $('#rCat').value;
    $('#rCat').innerHTML = A.categorias.map((c) => '<option value="' + esc(c.nombre) + '">' + esc(c.nombre) + ' · ' + c.puntos + ' pts' + (c.maxDia ? ' (máx ' + c.maxDia + '/día)' : '') + '</option>').join('');
    if (A.categorias.some((c) => c.nombre === prev)) $('#rCat').value = prev;
  }
  function llenarFechas(pref) {
    const A = areaObj($('#rArea').value), cat = A.categorias.find((c) => c.nombre === $('#rCat').value), cant = Math.max(1, Math.floor(+$('#rCant').value || 1));
    const prev = pref || $('#rFecha').value;
    $('#rFecha').innerHTML = diasFuturos().map((f) => {
      const m = cat ? motivoNoCabe(A, f, cat, cant) : '';
      return '<option value="' + f + '"' + (m ? ' data-no="1"' : '') + '>Entrega ' + fmt(entregaCliente(f)) + ' (se produce ' + fmt(f) + ')' + (m ? ' · sin cupo (' + esc(m) + ')' : ' · libre ' + uso(A, f).libre + ' pts') + '</option>';
    }).join('');
    if (prev && $('#rFecha').querySelector('option[value="' + prev + '"]')) $('#rFecha').value = prev;
    else { const p = primerCupo(A, cat, cant); if (p) $('#rFecha').value = p; }
    infoRes();
  }
  const primerCupo = (A, cat, cant) => (cat ? diasFuturos().find((f) => !motivoNoCabe(A, f, cat, cant)) : '') || '';
  function infoRes() {
    const A = areaObj($('#rArea').value), cat = A.categorias.find((c) => c.nombre === $('#rCat').value);
    const cant = Math.max(1, Math.floor(+$('#rCant').value || 1)), f = $('#rFecha').value;
    if (!cat || !f) { $('#rInfo').innerHTML = 'No hay días cargados para apartar.'; return; }
    const pts = r1(cat.puntos * cant), m = motivoNoCabe(A, f, cat, cant), p = primerCupo(A, cat, cant);
    $('#rInfo').innerHTML = '<div class="big">Entrega al cliente ' + fmt(entregaCliente(f)) + '</div>Se produce el ' + fmt(f) + '. ' +
      'Ocupa <b>' + pts + ' pts</b> de ' + (A.capacidad || 0) + ' de ese día de producción. ' +
      (m ? '<span class="bad">Ese día no cabe: ' + esc(m) + '.</span>' : '<span class="ok">Hay cupo.</span>') +
      (p ? '<br>Primera entrega posible para ' + cant + ' × ' + esc(cat.nombre) + ': <b>' + fmt(entregaCliente(p)) + '</b> (se produce ' + fmt(p) + ')' + (p !== f ? ' <button type="button" id="rUsarPrimero">Usar esa fecha</button>' : '')
        : '<br><span class="bad">No hay cupo para esa cantidad en las próximas semanas cargadas.</span>');
    $('#rOk').disabled = !!m;
    const b = $('#rUsarPrimero'); if (b) b.onclick = () => { $('#rFecha').value = p; infoRes(); };
  }
  function abrirReserva(fecha) {
    if (!state.data) return;
    if (!cfg.user) { toast('Primero escribe tu nombre de asesor', true); $('#btnSettings').click(); return; }
    if (!areaObj()) { toast('Esta área aún no está disponible para apartar cupo', true); return; }
    $('#rArea').value = state.area; llenarCats();
    $('#rCant').value = 1; $('#rCli').value = ''; $('#rPed').value = ''; $('#rNota').value = ''; $('#rMsg').textContent = ''; $('#rMsg').className = 'msg';
    $('#rFecha').innerHTML = ''; llenarFechas(fecha || '');
    $('#dlgRes').showModal();
  }
  async function confirmarReserva() {
    const A = areaObj($('#rArea').value), cant = Math.max(1, Math.floor(+$('#rCant').value || 1));
    const p = { area: A.area, fecha: $('#rFecha').value, categoria: $('#rCat').value, cantidad: cant, asesor: cfg.user,
      cliente: $('#rCli').value.trim(), idPedido: $('#rPed').value.trim(), nota: $('#rNota').value.trim() };
    if (!p.cliente) { $('#rMsg').textContent = 'Escribe el nombre del cliente.'; $('#rMsg').className = 'msg err'; $('#rCli').focus(); return; }
    $('#rOk').disabled = true;
    const e = await run('reservar', p, 'Cupo apartado: ' + A.nombre + ' · entrega ' + fmt(entregaCliente(p.fecha)) + ' (se produce ' + fmt(p.fecha) + ')');
    $('#rOk').disabled = false;
    if (e) { $('#rMsg').textContent = e; $('#rMsg').className = 'msg err'; if (state.data) llenarFechas(); return; }
    state.area = A.area; ls.set('osuc_area', state.area);
    const sem = monday(parseISO(entregaCliente(p.fecha))); if (iso(sem) !== iso(state.week)) { state.week = sem; load(); } else render();
    $('#dlgRes').close();
  }
  async function liberar(id) {
    const r = state.data.areas.flatMap((a) => a.reservas).find((x) => x.id === id); if (!r) return;
    if (!(await ask('Liberar cupo', '¿Liberar el cupo de ' + r.categoria + ' ×' + r.cantidad + ' (entrega ' + fmt(r.entregaCliente) + ') para ' + r.cliente + '? Queda disponible para otros.'))) return;
    run('cancelarReserva', { idReserva: id, asesor: cfg.user }, 'Cupo liberado');
  }

  // ───────── Mis reservas ─────────
  const misReservas = () => (state.data ? state.data.areas.flatMap((a) => a.reservas.map((r) => Object.assign({ areaN: a.nombre }, r))).filter((r) => esMio(r.asesor)) : []);
  function updateMias() {
    const n = misReservas().filter((r) => r.estado === 'Activa').length;
    $('#miasBadge').textContent = n; $('#miasBadge').hidden = !n;
  }
  function abrirMias() {
    const l = misReservas().sort((a, b) => b.entregaCliente.localeCompare(a.entregaCliente));
    $('#miasWho').textContent = cfg.user ? '· ' + cfg.user : '';
    $('#miasList').innerHTML = !cfg.user ? '<p class="small">Escribe tu nombre de asesor en ⚙ para ver tus reservas.</p>' : !l.length ? '<p class="small">No tienes reservas entre el ' + fmt(state.data.desde) + ' y el ' + fmt(state.data.hasta) + '.</p>' :
      '<table><thead><tr><th>Área</th><th>Entrega cliente</th><th>Producción</th><th>Cupo</th><th>Cliente</th><th>Estado</th><th></th></tr></thead><tbody>' +
      l.map((r) => '<tr><td>' + esc(r.areaN) + '</td><td><b>' + fmt(r.entregaCliente) + '</b></td><td>' + fmt(r.fecha) + '</td><td>' + esc(r.categoria) + ' ×' + r.cantidad + ' · ' + r1(r.puntosTotal) + ' pts</td>' +
        '<td>' + esc(r.cliente) + (r.idPedido ? ' · #' + esc(r.idPedido) : '') + (r.nota ? '<br><small>' + esc(r.nota) + '</small>' : '') + '</td><td><span class="st ' + esc(r.estado) + '">' + esc(r.estado) + '</span></td>' +
        '<td>' + (r.estado === 'Activa' ? '<button type="button" data-lib="' + esc(r.id) + '">Liberar</button>' : '') + '</td></tr>').join('') + '</tbody></table>' +
      '<p class="small">Usada = producción ya programó ese pedido (o la marcó como usada). Vencida = el día pasó sin usarse. Liberada = cancelada.</p>';
    $('#dlgMias').showModal();
  }

  // ───────── Eventos ─────────
  $('#tabs').onclick = (e) => { const b = e.target.closest('[data-area]'); if (!b) return; state.area = b.dataset.area; ls.set('osuc_area', state.area); render(); };
  $('#prevW').onclick = () => { state.week = addDays(state.week, -7); load(); };
  $('#nextW').onclick = () => { state.week = addDays(state.week, 7); load(); };
  $('#todayW').onclick = () => { state.week = monday(new Date()); load(); };
  $('#btnReload').onclick = () => load().then((e) => { if (!e) toast('Programación actualizada'); });
  $('#btnApartar').onclick = () => abrirReserva('');
  $('#btnMias').onclick = abrirMias;
  $('#soloMios').onchange = renderDays;
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-apartar]'); if (a) return abrirReserva(a.dataset.apartar);
    const l = e.target.closest('[data-lib]'); if (l) { if ($('#dlgMias').open) $('#dlgMias').close(); return liberar(l.dataset.lib); }
    const g = e.target.closest('[data-go]');
    if (g) {
      const [area, f] = g.dataset.go.split('|'); state.area = area; $('#qRes').hidden = true;
      const sem = monday(parseISO(f));
      if (iso(sem) !== iso(state.week)) { state.week = sem; load(); } else render();
    }
  });
  $('#q').oninput = renderBusqueda;
  $('#q').onfocus = renderBusqueda;
  $('#q').onblur = () => setTimeout(() => { if (!$('#qRes').matches(':hover')) $('#qRes').hidden = true; }, 150);
  $('#rArea').onchange = () => { llenarCats(); llenarFechas(); };
  $('#rCat').onchange = () => llenarFechas();
  $('#rCant').oninput = () => llenarFechas();
  $('#rFecha').onchange = infoRes;
  $('#rOk').onclick = confirmarReserva;
  $('#btnSettings').onclick = () => { $('#cfgUser').value = cfg.user; $('#dlgSettings').showModal(); };
  $('#cfgSave').onclick = () => {
    cfg.user = $('#cfgUser').value.trim(); ls.set('osuc_user', cfg.user);
    $('#dlgSettings').close(); load();
  };

  // Se actualiza sola cada 3 minutos mientras la pestaña esté visible (lo que producción programe aparece aquí).
  setInterval(() => { if (document.visibilityState === 'visible' && !state.busy && !document.querySelector('dialog[open]')) api('calendario').then((d) => { state.data = d; render(); }).catch(() => {}); }, 180000);
  load();
})();
