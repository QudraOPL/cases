/* Qudra Cases — front end */
(function () {
  'use strict';

  var F = window.QudraForms;
  var CFG = window.QUDRA_CONFIG || {};
  var CHUNK = 4 * 1024 * 1024; // 4 MB (multiple of 256 KB, required by Drive resumable uploads)

  var S = { token: null, user: null, statuses: [], orgs: [], cases: null, cur: null, thumbs: {}, blobs: {}, caseCache: {} };
  var ROLE = { admin: 'أدمن', staff: 'موظف', org: 'جهة', spec: 'توصيف', stock: 'مخزن', report: 'تقارير' };
  var PROSTHESIS = ['مشط القدم', 'تحت الركبة', 'مفصل الركبة', 'فوق الركبة', 'مفصل الحوض', 'تحت الكوع', 'فوق الكوع', 'مفصل الكتف', 'أخرى'];
  var METHODS = [['cash', 'كاش'], ['card', 'فيزا / كارت'], ['transfer', 'InstaPay / تحويل بنكي'], ['wallet', 'محفظة إلكترونية']];
  var CURRENCIES = ['EGP', 'USD', 'EUR', 'SAR', 'AED', 'KWD', 'GBP'];
  function blankLines() { return [0, 1, 2].map(function () { return { amount: '', currency: 'EGP', rate: '' }; }); }
  var COMPONENTS = ['السوكت', 'الركبة', 'القدم', 'اللاينر', 'الوصلات والمواسير', 'أخرى'];
  var DOC_ICON = { delivery: '📋', warranty: '🛡️', receipt: '🧾', spec: '📐', report: '📝' };

  /* ======================= utils ======================= */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function h(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fmtDT(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d)) return iso;
    var EN = window.I18N && I18N.en, hh = d.getHours(), ap = hh >= 12 ? (EN ? 'PM' : 'م') : (EN ? 'AM' : 'ص');
    hh = hh % 12 || 12;
    return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' · ' + hh + ':' + pad(d.getMinutes()) + ' ' + ap;
  }
  function fmtDay(iso) { var d = new Date(iso); return isNaN(d) ? '' : pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); }
  function fmtSize(b) {
    b = Number(b) || 0;
    if (b < 1024 * 1024) return Math.max(1, Math.round(b / 1024)) + ' KB';
    if (b < 1024 * 1024 * 1024) return (b / 1048576).toFixed(1) + ' MB';
    return (b / 1073741824).toFixed(2) + ' GB';
  }
  function statusIdx(s) { return Math.max(0, S.statuses.indexOf(s)); }
  function chip(s) { return '<span class="chip s' + statusIdx(s) + '">' + esc(s) + '</span>'; }
  function isStaff() { return S.user && (S.user.role === 'admin' || S.user.role === 'staff'); }
  function isAdmin() { return S.user && S.user.role === 'admin'; }
  // per-user permissions (edit / media / del); admins have all of them
  function can(p) { return !!S.user && (S.user.role === 'admin' || (S.user.role === 'staff' && (S.user.perms || ['edit', 'media']).indexOf(p) >= 0)); }
  function orgName(id) { var o = S.orgs.filter(function (x) { return x.id === id; })[0]; return o ? o.name : ''; }
  function getPath(o, p) { return p.split('.').reduce(function (a, k) { return a == null ? undefined : a[k]; }, o); }
  function setPath(o, p, v) {
    var ks = p.split('.'), last = ks.pop();
    var t = ks.reduce(function (a, k) { if (a[k] == null) a[k] = {}; return a[k]; }, o);
    t[last] = v;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  var toastTimer;
  function toast(msg, bad) {
    var t = $('#toast');
    t.textContent = msg;
    t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = ''; }, bad ? 4500 : 2600);
  }

  /* ======================= API ======================= */

  function api(action, payload) {
    var body = Object.assign({ action: action, token: S.token }, payload || {});
    var p = window.MOCK_API
      ? window.MOCK_API(body)
      : fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json(); });
    return p.then(function (j) {
      if (!j.ok) {
        if (j.error === 'auth' && action !== 'login') { logoutLocal(); toast(j.message || 'سجّل دخول تاني', true); }
        var e = new Error(j.message || j.error); e.code = j.error; throw e;
      }
      return j.data;
    }, function (e) {
      if (e && e.code) throw e;
      throw new Error('مفيش اتصال بالسيرفر. اتأكد من النت وجرب تاني.');
    });
  }

  /* ======================= boot / auth ======================= */

  function boot() {
    if (!window.MOCK_API && (!CFG.API_URL || CFG.API_URL.indexOf('PASTE_') === 0)) {
      $('#app').innerHTML = '<div class="login-wrap"><div class="login"><img class="logo" src="assets/logo.png" alt="qudra">' +
        '<p class="sub">لسه محتاج تحط لينك الـ Apps Script في ملف <b class="ltr">config.js</b></p></div></div>';
      return;
    }
    S.token = store.get('qudra_token');
    if (!S.token) return renderLogin();
    var saved = null;
    try { saved = JSON.parse(store.get('qudra_me') || 'null'); } catch (e) { saved = null; }
    if (saved && saved.user) {
      // open straight away from the saved session, and check it with the server in the background
      applyMe(saved);
      window.addEventListener('hashchange', route);
      route();
      api('me').then(function (d) { applyMe(d); }).catch(function () { /* api() handles expired sessions */ });
      return;
    }
    $('#app').innerHTML = '<div class="spinner"></div>';
    api('me').then(function (d) {
      applyMe(d);
      window.addEventListener('hashchange', route);
      route();
    }).catch(function () { renderLogin(); });
  }

  function applyMe(d) {
    S.user = d.user; S.statuses = d.statuses; S.orgs = d.orgs; S.engineers = d.engineers || S.engineers || []; S.quotes = d.quotes || 0; S.notifs = d.notifs || 0; drawBell();
    startLive();
    store.set('qudra_me', JSON.stringify({ user: d.user, statuses: d.statuses, orgs: d.orgs, engineers: S.engineers }));
    if (!S.cases) {
      try { S.cases = JSON.parse(store.get('qudra_cases_' + d.user.id) || 'null'); } catch (e) { S.cases = null; }
    }
  }

  // Tutorial video on the login screen: Arabic or English, wide or vertical
  function openTutorial() {
    var lang = window.I18N && I18N.en ? 'en' : 'ar';
    var mobile = window.matchMedia('(max-width: 760px), (orientation: portrait) and (max-width: 1100px)').matches;
    var name = 'assets/tutorial/' + lang + '-' + (mobile ? 'mobile' : 'desktop');
    var bg = document.createElement('div');
    bg.className = 'tut-bg' + (mobile ? ' tut-v' : '');
    bg.innerHTML = '<div class="tut-box"><button type="button" class="tut-x" title="إغلاق">✕</button>' +
      '<video src="' + name + '.mp4?v=1" poster="' + name + '.jpg?v=1" controls autoplay playsinline preload="auto"></video></div>';
    function close() { var v = bg.querySelector('video'); v.pause(); v.removeAttribute('src'); v.load(); bg.remove(); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    bg.addEventListener('click', function (e) { if (e.target === bg) close(); });
    bg.querySelector('.tut-x').onclick = close;
    document.addEventListener('keydown', onKey);
    document.body.appendChild(bg);
  }

  function renderLogin() {
    S.token = null; S.user = null;
    window.removeEventListener('hashchange', route);
    $('#app').innerHTML =
      '<div class="login-wrap"><div class="login">' +
      '<img class="logo" src="assets/logo.png" alt="qudra">' +
      '<div class="sub">ملفات الحالات · مركز قدرة للأطراف الصناعية</div>' +
      '<form id="lf" autocomplete="on">' +
      '<label class="f"><span>اسم المستخدم</span><input class="i ltr" name="username" autocomplete="username" autocapitalize="none" required></label>' +
      '<label class="f"><span>الباسورد</span><input class="i ltr" type="password" name="password" autocomplete="current-password" required></label>' +
      '<div class="err" id="lerr"></div>' +
      '<button class="btn primary" type="submit">دخول</button>' +
      '</form>' +
      '<button type="button" class="tut-btn" id="tutBtn"><span class="tut-play"><svg width="14" height="14" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg></span><span><b>شاهد شرح الأبلكيشن</b><small>فيديو أقل من دقيقة</small></span></button>' +
      I18N.button('login-lang') + '</div></div>';
    $('#tutBtn').onclick = openTutorial;
    $('#lf').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = $('#lf button'); btn.disabled = true; $('#lerr').textContent = '';
      api('login', { username: this.username.value, password: this.password.value }).then(function (d) {
        S.token = d.token; S.cases = null;
        store.set('qudra_token', d.token);
        applyMe(d);
        window.addEventListener('hashchange', route);
        if (!location.hash) location.hash = '#/cases'; else route();
      }).catch(function (err) { $('#lerr').textContent = err.message; btn.disabled = false; });
    });
  }

  function logoutLocal() {
    stopLive();
    closeBell(); var nb = $('#nbell'); if (nb) nb.remove();
    if (S.user) store.del('qudra_cases_' + S.user.id);
    store.del('qudra_token'); store.del('qudra_me');
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
    S.cases = null; S.cur = null; S.thumbs = {}; S.blobs = {}; S.caseCache = {};
    renderLogin();
  }

  function logout() {
    api('logout').catch(function () { /* ignore */ });
    logoutLocal();
  }

  /* ======================= shell / router ======================= */

  function shell(active) {
    var nav = S.user.role === 'spec' || S.user.role === 'stock' || S.user.role === 'report' ? [] : [['cases', '#/cases', 'الحالات']];
    if (isAdmin() || S.user.role === 'report') nav.push(['reports', '#/reports', 'Reports']);
    if (isAdmin() || S.user.role === 'spec') nav.push(['specs', '#/specs', 'التوصيف']);
    if (isAdmin() || S.user.role === 'stock') nav.push(['stock', '#/stock', 'المخزن']);
    if (isAdmin() || (S.quotes > 0 && S.user.role !== 'org')) nav.push(['quotes', '#/quotes', 'عروض الأسعار']);
    if (isAdmin()) nav.push(['orgs', '#/orgs', 'الجهات'], ['users', '#/users', 'المستخدمين'], ['settings', '#/settings', 'الإعدادات']);
    if (S.user.isOwner) nav.push(['trash', '#/trash', 'المحذوفات']);
    nav.push(['account', '#/account', 'حسابي']);
    var who = esc(S.user.name) + (S.user.role === 'org' ? ' · <span class="org">' + esc(orgName(S.user.orgId)) + '</span>' : ' · ' + ROLE[S.user.role]);
    $('#app').innerHTML =
      '<header class="topbar"><a href="' + (S.user.role === 'spec' ? '#/specs' : S.user.role === 'stock' ? '#/stock' : S.user.role === 'report' ? '#/reports' : '#/cases') + '"><img class="logo" src="assets/logo-white.png" alt="qudra"></a>' +
      '<nav>' + nav.map(function (n) { return '<a href="' + n[1] + '"' + (n[0] === active ? ' class="on"' : '') + '>' + n[2] + '</a>'; }).join('') + '</nav>' +
      '<div class="who"><span>' + who + '</span>' + I18N.button() + '<button id="lo">خروج</button></div></header><main id="main"></main>';
    $('#lo').onclick = logout;
    drawBell();
    return $('#main');
  }

  /* ======================= notifications bell (bottom corner) ======================= */
  var BELL_SVG = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>';
  function drawBell() {
    var b = $('#nbell');
    if (!S.user || S.user.role === 'org') { if (b) b.remove(); closeBell(); return; }
    if (!b) {
      b = h('<button id="nbell" class="nbell" title="الإشعارات">' + BELL_SVG + '<span class="nbadge" hidden></span></button>');
      document.body.appendChild(b);
      b.onclick = function (e) { e.stopPropagation(); if ($('#npanel')) closeBell(); else openBell(); };
    }
    var n = S.notifs || 0, badge = $('.nbadge', b);
    badge.hidden = !n; badge.textContent = n > 99 ? '99+' : n;
    b.classList.toggle('has', !!n);
  }
  function closeBell() { var p = $('#npanel'); if (p) p.remove(); document.removeEventListener('click', bellOutside, true); }
  function bellOutside(e) { var p = $('#npanel'); if (p && !p.contains(e.target) && !$('#nbell').contains(e.target)) closeBell(); }
  function openBell() {
    var p = h('<div id="npanel" class="npanel"><div class="nhead"><b>الإشعارات</b></div><div class="nlist"><div class="spinner"></div></div></div>');
    document.body.appendChild(p);
    setTimeout(function () { document.addEventListener('click', bellOutside, true); }, 0);
    api('listNotifs').then(function (list) {
      var box = $('.nlist', p); if (!box) return;
      box.innerHTML = list.length ? list.map(function (n) {
        return '<a class="nitem' + (n.read ? '' : ' new') + '" href="' + esc(n.link || '#') + '"><span class="nic">' + (n.kind === 'quote' ? '💰' : n.kind === 'report' ? '📝' : '🔔') + '</span><span class="nt">' + esc(n.text) +
          '<small>' + (n.by ? esc(n.by) + ' · ' : '') + '<span class="ltr">' + esc(fmtDT(n.at)) + '</span></small></span></a>';
      }).join('') : '<div class="muted nempty">مفيش إشعارات</div>';
      $$('.nitem', box).forEach(function (a) { a.onclick = function () { closeBell(); }; });
      if (S.notifs) api('readNotifs').then(function () { S.notifs = 0; drawBell(); }).catch(function () { /* ignore */ });
    }).catch(function (e) { var box = $('.nlist', p); if (box) box.innerHTML = '<div class="err">' + esc(e.message) + '</div>'; });
  }

  function route() {
    if (!S.user) return;
    closeModal();
    var parts = (location.hash || '#/cases').replace(/^#\/?/, '').split('/');
    var p0 = parts[0];
    if (S.user.role === 'spec' && ['specs', 'spec', 'account', 'quotes', 'quote'].indexOf(p0) < 0) { location.replace('#/specs'); return; }
    if (S.user.role === 'stock' && ['stock', 'account', 'quotes', 'quote'].indexOf(p0) < 0) { location.replace('#/stock'); return; }
    if (S.user.role === 'report' && ['reports', 'report', 'account'].indexOf(p0) < 0) { location.replace('#/reports'); return; }
    if ((p0 === 'reports' || p0 === 'report') && (isAdmin() || S.user.role === 'report')) return p0 === 'report' && parts[1] ? viewReportEdit(parts[1]) : viewReportsList();
    if ((p0 === 'quotes' || p0 === 'quote') && S.user.role !== 'org') {
      if (p0 === 'quote' && parts[1] === 'new' && parts[2] && isAdmin()) return viewQuoteEditor(null, parts[2]);
      if (p0 === 'quote' && parts[1] && parts[2] === 'edit' && isAdmin()) return viewQuoteEditor(parts[1]);
      if (p0 === 'quote' && parts[1]) return viewQuote(parts[1]);
      return viewQuotes();
    }
    if (p0 === 'stock' && (isAdmin() || S.user.role === 'stock')) return viewStock();
    if ((p0 === 'specs' || p0 === 'spec') && (isAdmin() || S.user.role === 'spec')) {
      if (p0 === 'spec' && parts[1] === 'new') return viewSpecEditor(null);
      if (p0 === 'spec' && parts[1] && parts[2] === 'edit') return viewSpecEditor(parts[1]);
      if (p0 === 'spec' && parts[1]) return viewSpec(parts[1]);
      return viewSpecs();
    }
    if (p0 === 'case' && parts[1]) {
      if (parts[2] === 'new' && parts[3]) return viewDoc(parts[1], parts[3], null);
      if (parts[2] === 'doc' && parts[3]) return viewDoc(parts[1], null, parts[3]);
      return viewCase(parts[1], parts[2] || 'status');
    }
    if (p0 === 'orgs' && isAdmin()) return viewOrgs();
    if (p0 === 'users' && isAdmin()) return viewUsers();
    if (p0 === 'settings' && isAdmin()) return viewSettings();
    if (p0 === 'account') return viewAccount();
    if (p0 === 'trash' && S.user.isOwner) return viewTrash();
    return viewCases();
  }

  /* ======================= live updates =======================
     The server keeps a "last change" stamp. Every 10 seconds we ask for it; when someone else changed
     something we quietly reload the screen that is open. We wait while the user is typing, has a window
     open, is uploading, or is on a page they are editing (forms, specs, settings, account). */

  var LIVE = null;
  // Every 6 seconds, and right away when the tab/app comes back to the screen
  var lastTyped = 0;
  document.addEventListener('input', function () { lastTyped = Date.now(); }, true);
  document.addEventListener('keydown', function () { lastTyped = Date.now(); }, true);
  function liveNow() { if (LIVE && !document.hidden) liveTick(); }
  document.addEventListener('visibilitychange', liveNow);
  window.addEventListener('focus', liveNow);
  function startLive() { if (!LIVE) LIVE = setInterval(liveTick, 6000); }
  function stopLive() { clearInterval(LIVE); LIVE = null; S.stamp = null; }
  function liveBusy() {
    // only while the user is actually typing (a field that just has focus, e.g. after picking a date, doesn't block updates)
    var a = document.activeElement;
    if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.id !== 'q' && Date.now() - lastTyped < 15000) return true;
    if ($('.modal-bg') || $('.cam') || uploading.length) return true;
    var p = (location.hash || '#/cases').replace(/^#\/?/, '').split('/');
    if (p[0] === 'case' && (p[2] === 'doc' || p[2] === 'new')) return true;
    if (p[0] === 'spec' && (p[1] === 'new' || p[2] === 'edit')) return true;
    if (p[0] === 'quote' && (p[1] === 'new' || p[2] === 'edit')) return true;
    return ['settings', 'account'].indexOf(p[0]) >= 0;
  }
  var liveRunning = false;
  function liveTick() {
    if (!S.token || !S.user || document.hidden || liveRunning) return;
    liveRunning = true; setTimeout(function () { liveRunning = false; }, 4000);
    api('stamp').then(function (d) {
      if (S.stamp == null) { S.stamp = d.stamp; return; }
      if (d.stamp === S.stamp || liveBusy()) return;
      S.stamp = d.stamp;
      if (S.user.role !== 'org') api('me').then(function (m) { // new notifications + a quotation given to me shows its tab
        if ((m.notifs || 0) !== (S.notifs || 0)) { S.notifs = m.notifs || 0; drawBell(); }
        if (!isAdmin() && (m.quotes || 0) !== (S.quotes || 0)) { S.quotes = m.quotes || 0; if (!liveBusy()) route(); }
      }).catch(function () { /* ignore */ });
      var p = (location.hash || '#/cases').replace(/^#\/?/, '').split('/');
      if (p[0] === 'case' && p[1]) {
        var id = p[1];
        return api('getCase', { id: id }).then(function (c) {
          S.caseCache[id] = c;
          if (location.hash.indexOf('#/case/' + id) !== 0 || liveBusy()) return;
          if (S.cur && JSON.stringify(S.cur) === JSON.stringify(c)) return;
          S.cur = c; refreshCaseParts();
        });
      }
      if (p[0] === '' || p[0] === 'cases') {
        return api('listCases').then(function (c) { setCases(c); if (!liveBusy()) drawList(); });
      }
      var y = window.scrollY; route();
      setTimeout(function () { window.scrollTo(0, y); }, 900);
    }).catch(function () { /* offline for a moment: try again next time */ });
  }

  /* ======================= modal ======================= */

  function openModal(title, body, buttons) {
    closeModal();
    var bg = h('<div class="modal-bg"><div class="modal"><h2>' + esc(title) + '</h2><div class="mb"></div><div class="err"></div><div class="row mbtns"></div></div></div>');
    $('.mb', bg).appendChild(typeof body === 'string' ? h('<div>' + body + '</div>') : body);
    (buttons || []).forEach(function (b) {
      var el = h('<button class="btn ' + (b.cls || '') + '">' + esc(b.label) + '</button>');
      el.onclick = function () {
        if (!b.onClick) return closeModal();
        $('.err', bg).textContent = '';
        el.disabled = true;
        Promise.resolve(b.onClick(bg)).then(function (r) { if (r !== false) closeModal(); else el.disabled = false; })
          .catch(function (e) { $('.err', bg).textContent = e.message; el.disabled = false; });
      };
      $('.mbtns', bg).appendChild(el);
    });
    bg.addEventListener('mousedown', function (e) { if (e.target === bg) closeModal(); });
    document.body.appendChild(bg);
    var first = $('input,select,textarea', bg); if (first) first.focus();
    return bg;
  }
  function closeModal() { $$('.modal-bg').forEach(function (m) { m.remove(); }); }

  /* ======================= cases list ======================= */

  var listState = { q: '', status: '', org: '' };

  function viewCases() {
    var main = shell('cases');
    main.classList.add('board-wide');
    main.innerHTML =
      '<div class="row"><h1>الحالات</h1><span class="spacer"></span>' +
      (can('edit') ? '<button class="btn primary" id="newCase">+ حالة جديدة</button>' : '') + '</div>' +
      '<div class="toolbar">' +
      '<input class="i search" id="q" placeholder="بحث بالاسم أو التليفون أو رقم الملف أو الرقم القومي" value="' + esc(listState.q) + '">' +
      (isStaff() ? '<select class="i" id="fo"><option value="">كل الجهات</option><option value="-">بدون جهة</option>' +
        S.orgs.map(function (o) { return '<option value="' + esc(o.id) + '"' + (listState.org === o.id ? ' selected' : '') + '>' + esc(o.name) + '</option>'; }).join('') + '</select>' : '') +
      '</div><div class="stats" id="stats"></div><div id="list" style="margin-top:14px"><div class="spinner"></div></div>';
    if (isStaff()) {
      if ($('#newCase')) $('#newCase').onclick = function () { caseModal(null); };
      $('#fo').value = listState.org;
      $('#fo').onchange = function () { listState.org = this.value; drawList(); };
    }
    $('#q').oninput = function () { listState.q = this.value; drawList(); };
    if (S.cases) drawList();
    api('listCases').then(function (c) { setCases(c); drawList(); }).catch(function (e) { $('#list').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  function setCases(c) {
    S.cases = c;
    if (S.user) store.set('qudra_cases_' + S.user.id, JSON.stringify(c));
  }

  function drawList() {
    if (!S.cases || !$('#list')) return;
    var q = listState.q.trim().toLowerCase();
    var base = S.cases.filter(function (c) {
      if (listState.org === '-' && c.orgId) return false;
      if (listState.org && listState.org !== '-' && c.orgId !== listState.org) return false;
      if (!q) return true;
      return [c.name, c.phone, c.fileNo, c.nationalId, c.orgName, c.guardian].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    // Board: one column per status. A case sits in the column of its current status, so updating
    // the status moves it. Staff can also drag a card to another column on a computer.
    $('#stats').innerHTML = can('edit') ? '<span class="muted small board-hint">اسحب أي حالة لعمود تاني علشان تغيّر مرحلتها</span>' : '';
    if (!S.cases.length) { $('#list').innerHTML = '<div class="empty">لسه مفيش حالات متسجلة</div>'; return; }
    if (!base.length) { $('#list').innerHTML = '<div class="empty">مفيش حالات بالبحث ده</div>'; return; }
    var byS = {};
    S.statuses.forEach(function (st) { byS[st] = []; });
    base.forEach(function (c) { (byS[c.status] || (byS[c.status] = [])).push(c); });
    var cols = S.statuses.concat(Object.keys(byS).filter(function (k) { return S.statuses.indexOf(k) < 0 && byS[k].length; }));
    $('#list').innerHTML = '<div class="board">' + cols.map(function (st) {
      var list = byS[st].slice().sort(function (a, b) { return String(b.updatedAt).localeCompare(String(a.updatedAt)); });
      return '<div class="bcol" data-s="' + esc(st) + '"><div class="bcolh">' + chip(st) + '<b>' + list.length + '</b></div><div class="bcolb">' +
        (list.length ? list.map(function (c) {
          return '<div class="case-card bcard" data-id="' + esc(c.id) + '"' + (can('edit') ? ' draggable="true"' : '') + '>' +
            '<div class="top">' + folderSvg() + '<div style="flex:1;min-width:0"><div class="nm">' + esc(c.name) + '</div><div class="fno">' + esc(c.fileNo) + '</div></div></div>' +
            '<div class="meta">' + (c.orgName ? '<span class="chip org">' + esc(c.orgName) + '</span>' : '') +
            (c.prosthesisType ? '<span>' + esc(c.prosthesisType) + '</span>' : '') + '</div>' +
            (c.engineer ? '<div class="meta small">👷 ' + esc(c.engineer) + '</div>' : '') +
            visitsMeta(c) +
            '<div class="meta small">آخر تحديث: ' + esc(fmtDT(c.updatedAt)) + '</div></div>';
        }).join('') : '<div class="bempty">—</div>') + '</div></div>';
    }).join('') + '</div>';
    $$('.case-card').forEach(function (el) { el.onclick = function () { location.hash = '#/case/' + el.dataset.id; }; });
    if (can('edit')) bindBoardDrag();
  }

  function bindBoardDrag() {
    var dragId = null;
    $$('.bcard').forEach(function (el) {
      el.addEventListener('dragstart', function (e) { dragId = el.dataset.id; el.classList.add('dragging'); try { e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move'; } catch (x) { /* old browsers */ } });
      el.addEventListener('dragend', function () { el.classList.remove('dragging'); $$('.bcol.over').forEach(function (c) { c.classList.remove('over'); }); });
    });
    $$('.bcol').forEach(function (col) {
      col.addEventListener('dragover', function (e) { if (!dragId) return; e.preventDefault(); col.classList.add('over'); });
      col.addEventListener('dragleave', function (e) { if (!col.contains(e.relatedTarget)) col.classList.remove('over'); });
      col.addEventListener('drop', function (e) {
        e.preventDefault(); col.classList.remove('over');
        var id = dragId; dragId = null;
        var c = (S.cases || []).filter(function (x) { return x.id === id; })[0], st = col.dataset.s;
        if (!c || c.status === st) return;
        var old = { status: c.status, updatedAt: c.updatedAt };
        c.status = st; c.updatedAt = new Date().toISOString(); drawList();
        api('setStatus', { id: id, status: st, note: '' }).then(function (nd) {
          S.caseCache[id] = nd; Object.assign(c, { status: nd.case.status, updatedAt: nd.case.updatedAt }); setCases(S.cases); drawList();
          toast('اتنقلت لـ ' + st);
        }).catch(function (err) { Object.assign(c, old); drawList(); toast(err.message, true); });
      });
    });
  }

  function folderSvg() {
    return '<svg class="folder-ico" viewBox="0 0 34 28"><path d="M2 5a3 3 0 0 1 3-3h8l3 3h13a3 3 0 0 1 3 3v15a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="#00dfbe"/><path d="M2 10h30v13a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="#3370e7"/></svg>';
  }

  function caseModal(c) {
    c = c || {};
    var orgOpts = '<option value="">بدون جهة (عميل مباشر)</option>' + S.orgs.filter(function (o) { return o.active || o.id === c.orgId; })
      .map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.name) + '</option>'; }).join('');
    var body = h('<div style="display:grid;gap:12px">' +
      '<label class="f"><span>اسم العميل *</span><input class="i" name="name"></label>' +
      '<div class="grid2"><label class="f"><span>رقم التليفون</span><input class="i ltr" name="phone" inputmode="tel"></label>' +
      '<label class="f"><span>الرقم القومي</span><input class="i ltr" name="nationalId" inputmode="numeric"></label></div>' +
      '<label class="f"><span>ولي الأمر (لو موجود)</span><input class="i" name="guardian"></label>' +
      '<div class="grid2"><label class="f"><span>الجهة</span><select class="i" name="orgId">' + orgOpts + '</select></label>' +
      '<label class="f"><span>نوع الطرف</span><select class="i" name="prosthesisType"><option value="">—</option>' +
      PROSTHESIS.concat(c.prosthesisType && PROSTHESIS.indexOf(c.prosthesisType) < 0 ? [c.prosthesisType] : []).map(function (p) { return '<option value="' + esc(p) + '">' + esc(p) + '</option>'; }).join('') + '</select></label></div>' +
      '<label class="f"><span>المهندس المسؤول</span><select class="i" name="engSel"><option value="">—</option>' +
      (S.engineers || []).concat(c.engineer && (S.engineers || []).indexOf(c.engineer) < 0 ? [c.engineer] : []).map(function (e) { return '<option value="' + esc(e) + '">' + esc(e) + '</option>'; }).join('') +
      '<option value="__other">✎ اسم تاني…</option></select><input class="i" name="engOther" placeholder="اكتب اسم المهندس" style="display:none;margin-top:6px"></label>' +
      (c.id ? '' : '<label class="f"><span>الحالة</span><select class="i" name="status">' + S.statuses.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + '</option>'; }).join('') + '</select></label>') +
      '<label class="f"><span>ملاحظات</span><textarea class="i" name="notes"></textarea></label></div>');
    ['name', 'phone', 'nationalId', 'guardian', 'orgId', 'prosthesisType', 'notes'].forEach(function (k) { if (c[k] != null) $('[name=' + k + ']', body).value = c[k]; });
    var engSel = $('[name=engSel]', body), engOther = $('[name=engOther]', body);
    engSel.value = c.engineer || '';
    engSel.onchange = function () { engOther.style.display = engSel.value === '__other' ? '' : 'none'; if (engSel.value === '__other') engOther.focus(); };
    openModal(c.id ? 'تعديل بيانات الحالة' : 'حالة جديدة', body, [
      {
        label: c.id ? 'حفظ' : 'تسجيل الحالة', cls: 'primary', onClick: function () {
          var f = { id: c.id };
          $$('[name]', body).forEach(function (i) { if (i.name !== 'engSel' && i.name !== 'engOther') f[i.name] = i.value; });
          f.engineer = engSel.value === '__other' ? engOther.value.trim() : engSel.value;
          return api('saveCase', { case: f }).then(function (d) {
            S.cur = d; S.caseCache[d.case.id] = d; S.cases = null;
            toast(c.id ? 'اتحفظ' : 'اتسجلت الحالة واتعملها فولدر ' + d.case.fileNo);
            if (c.id) drawCase(); else location.hash = '#/case/' + d.case.id;
          });
        }
      },
      { label: 'إلغاء' }
    ]);
  }

  /* ======================= case page ======================= */

  function viewCase(id, tab) {
    var main = shell('cases');
    if (!(S.cur && S.cur.case.id === id) && S.caseCache[id]) S.cur = S.caseCache[id];
    var shown = !!(S.cur && S.cur.case.id === id);
    if (shown) drawCase(tab);
    else {
      var li = (S.cases || []).filter(function (c) { return c.id === id; })[0];
      main.innerHTML = li ? '<div class="case-head"><button class="back" onclick="location.hash=\'#/cases\'">→</button>' + folderSvg() +
        '<div class="t"><h1>' + esc(li.name) + '</h1><div class="fno"><span class="ltr">' + esc(li.fileNo) + '</span></div></div>' + chip(li.status) + '</div><div class="spinner"></div>'
        : '<div class="spinner"></div>';
    }
    var before = shown ? JSON.stringify(S.cur) : '';
    api('getCase', { id: id }).then(function (d) {
      S.caseCache[id] = d;
      if (!$('#main') || (location.hash.indexOf('#/case/' + id) !== 0)) return;
      S.cur = d;
      // redraw only when something changed, and never while the user is typing
      if (!shown) drawCase(tab);
      else if (JSON.stringify(d) !== before && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) refreshCaseParts();
    }).catch(function (e) { main.innerHTML = '<div class="empty">' + esc(e.message) + '<br><br><a href="#/cases">رجوع للحالات</a></div>'; });
  }

  function currentTab() { var p = location.hash.split('/'); return p[3] || 'status'; }

  function drawCase(tab) {
    tab = tab || currentTab();
    var d = S.cur, c = d.case;
    var main = $('#main');
    main.innerHTML =
      '<div id="casePage"><div class="case-head">' +
      '<button class="back" onclick="location.hash=\'#/cases\'" title="رجوع">→</button>' + folderSvg() +
      '<div class="t"><h1>' + esc(c.name) + '</h1><div class="fno"><span class="ltr">' + esc(c.fileNo) + '</span>' +
      (c.orgName ? ' · ' + esc(c.orgName) : '') + '</div></div>' + chip(c.status) +
      (can('edit') ? '<button class="btn sm" id="editCase">تعديل البيانات</button>' : '') +
      (can('del') ? '<button class="btn sm danger" id="delCase">مسح</button>' : '') + '</div>' +
      '<div class="tabs" id="tabs"></div><div id="tabBody"></div></div>';
    if (can('edit')) $('#editCase').onclick = function () { caseModal(c); };
    if (can('del')) $('#delCase').onclick = function () {
      openModal('مسح الحالة', '<p>هتتمسح الحالة <b>' + esc(c.name) + '</b> وكل بياناتها. ' + TRASH_NOTE() + ' متأكد؟</p>', [
        { label: 'أيوه امسح', cls: 'primary', onClick: function () { return api('deleteCase', { id: c.id }).then(function () { S.cases = null; S.cur = null; toast('اتمسحت'); location.hash = '#/cases'; }); } },
        { label: 'لأ' }
      ]);
    };
    drawTabs(tab);
  }

  function drawTabs(tab) {
    var d = S.cur;
    var nRep = d.docs.filter(function (x) { return x.type === 'report'; }).length;
    var tabs = [['status', 'الحالة والبيانات', null], ['media', 'الصور والفيديوهات', caseMedia().length], ['docs', 'النماذج', d.docs.length - nRep], ['maint', 'الصيانة', (d.maint || []).length]];
    if (isStaff()) tabs.push(['report', 'Report', nRep]); // internal letters, never shown to organizations
    else if (tab === 'report') tab = 'status';
    if (S.user.role === 'staff' && !can('edit')) { tabs = tabs.filter(function (t) { return t[0] !== 'docs'; }); if (tab === 'docs') tab = 'status'; } // no forms without "edit"
    $('#tabs').innerHTML = tabs.map(function (t) {
      return '<button data-t="' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + (t[2] != null ? '<span class="n">' + t[2] + '</span>' : '') + '</button>';
    }).join('');
    $$('#tabs button').forEach(function (b) {
      b.onclick = function () { history.replaceState(null, '', '#/case/' + d.case.id + '/' + b.dataset.t); drawTabs(b.dataset.t); };
    });
    var body = $('#tabBody');
    if (tab === 'media') drawMedia(body);
    else if (tab === 'docs') drawDocs(body);
    else if (tab === 'maint') drawMaint(body);
    else if (tab === 'report') drawReports(body);
    else drawStatus(body);
  }

  function refreshCaseParts() { if ($('#casePage')) drawCase(currentTab()); }

  /* ---------- fittings (بروفة) & follow-ups (متابعة) ---------- */

  // [key, plural, singular, has attendance buttons]
  var VISIT_KINDS = [['fittings', 'البروفات', 'بروفة', true], ['followups', 'المتابعات', 'متابعة', true]];

  function visitItem(x) {
    if (x && typeof x === 'object') return { date: x.date || '', status: x.status === 'came' || x.status === 'missed' ? x.status : '' };
    return { date: x || '', status: '' };
  }

  function visitsOf(c) {
    var v = c.visits || {};
    return { fittings: (v.fittings || []).map(visitItem), followups: (v.followups || []).map(visitItem) };
  }

  function visitsMeta(c) {
    var v = visitsOf(c);
    if (!v.fittings.length && !v.followups.length) return '';
    var missed = v.fittings.concat(v.followups).filter(function (x) { return x.status === 'missed'; }).length;
    var parts = [];
    if (v.fittings.length) parts.push('<span>بروفة ×' + v.fittings.length + '</span>');
    if (v.followups.length) parts.push('<span>متابعة ×' + v.followups.length + '</span>');
    if (missed) parts.push('<span class="miss">غياب ×' + missed + '</span>');
    return '<div class="meta small">' + parts.join('<span>·</span>') + '</div>';
  }

  function daysText(n) { return n === 1 ? 'يوم' : n === 2 ? 'يومين' : n >= 3 && n <= 10 ? n + ' أيام' : n + ' يوم'; }

  var ATT = { came: '<span class="att came">✓ حضر</span>', missed: '<span class="att missed">✗ لم يحضر</span>' };

  function visitList(items, one) {
    if (!items.length) return '<div class="muted small">لسه مفيش</div>';
    var prev = null;
    return '<ol class="visits">' + items.map(function (it, i) {
      var d = it.date, gap = '';
      if (d && prev) {
        var n = Math.round((new Date(d + 'T00:00:00') - new Date(prev + 'T00:00:00')) / 86400000);
        gap = '<span class="gap">' + (n >= 0 ? 'بعد ' + daysText(n) + ' من اللي قبلها' : '') + '</span>';
      }
      if (d) prev = d;
      return '<li><b>' + one + ' ' + (i + 1) + '</b><span>' + (d ? F.fmtDate(d) : '<span class="muted">لسه متحددش</span>') + '</span>' +
        (ATT[it.status] || '') + gap + '</li>';
    }).join('') + '</ol>';
  }

  function visitsCard(c) {
    var v = visitsOf(c);
    var card = h('<div class="card" style="margin-bottom:16px"><h2>البروفات والمتابعات</h2><div class="grid2 vgrid"></div></div>');
    var grid = $('.vgrid', card);
    if (!can('edit')) {
      VISIT_KINDS.forEach(function (k) {
        var missed = v[k[0]].filter(function (x) { return x.status === 'missed'; }).length;
        grid.appendChild(h('<div><div class="vhead">' + k[1] + ' <span class="chip">' + v[k[0]].length + '</span>' +
          (missed ? ' <span class="chip miss">غياب ' + missed + '</span>' : '') + '</div>' + visitList(v[k[0]], k[2]) + '</div>'));
      });
      return card;
    }
    function payload() {
      return { id: c.id, fittings: v.fittings, followups: v.followups };
    }
    var saving = false;
    function save(msg, btn) {
      if (saving) return;
      saving = true; if (btn) btn.disabled = true;
      api('setVisits', payload()).then(function (nd) {
        saving = false;
        S.cur = nd; S.caseCache[nd.case.id] = nd; S.cases = null; toast(msg); drawCase('status');
      }).catch(function (e) { saving = false; toast(e.message, true); if (btn) btn.disabled = false; });
    }
    VISIT_KINDS.forEach(function (k) {
      // rows are added one at a time with "+", so existing dates and attendance are never touched
      var col = h('<div><div class="vhead">' + k[1] + ' <span class="chip vn"></span></div><div class="vdates"></div>' +
        '<button type="button" class="btn sm vadd">+ ' + k[2] + '</button></div>');
      var dates = $('.vdates', col), list = v[k[0]];
      function draw() {
        $('.vn', col).textContent = list.length;
        dates.innerHTML = list.length ? list.map(function (it, i) {
          return '<div class="vdate' + (k[3] ? ' att-row' : '') + '"><span>' + k[2] + ' ' + (i + 1) + '</span>' +
            '<input class="i" type="date" data-i="' + i + '" value="' + esc(it.date) + '">' +
            '<div class="att-btns">' + (k[3] ? '<button type="button" class="attb came' + (it.status === 'came' ? ' on' : '') + '" data-i="' + i + '" data-s="came">✓ حضر</button>' +
              '<button type="button" class="attb missed' + (it.status === 'missed' ? ' on' : '') + '" data-i="' + i + '" data-s="missed">✗ لم يحضر</button>' : '') +
            '<button type="button" class="attb vdel" data-i="' + i + '" title="امسح ' + k[2] + ' ' + (i + 1) + '">🗑</button></div>' +
            '</div>';
        }).join('') : '<div class="muted small" style="margin-bottom:8px">لسه مفيش</div>';
        $$('input', dates).forEach(function (inp) { inp.onchange = function () { list[+inp.dataset.i].date = inp.value; }; });
        $$('.attb.came, .attb.missed', dates).forEach(function (b) {
          b.onclick = function () {
            var it = list[+b.dataset.i];
            it.status = it.status === b.dataset.s ? '' : b.dataset.s; // pressing the active one again clears it
            draw();
            save(it.status === 'came' ? 'اتسجل إن الحالة حضرت' : it.status === 'missed' ? 'اتسجل إن الحالة لم تحضر' : 'اتشال التسجيل');
          };
        });
        $$('.vdel', dates).forEach(function (b) {
          b.onclick = function () {
            var i = +b.dataset.i, it = list[i];
            if ((it.date || it.status) && !confirmInline(b, 'متأكد؟')) return;
            list.splice(i, 1); draw();
            if (it.date || it.status) save('اتمسحت ال' + k[2]);
          };
        });
      }
      $('.vadd', col).onclick = function () {
        if (list.length >= 50) return;
        list.push({ date: '', status: '' }); draw();
        var last = $$('input[type=date]', dates).pop(); if (last) last.focus();
      };
      draw();
      grid.appendChild(col);
    });
    var bar = h('<div class="row" style="margin-top:14px"><button class="btn primary">حفظ المواعيد</button><span class="muted small">الجهة بتشوف المواعيد والحضور عشان تعرف التأخير من فين</span></div>');
    $('button', bar).onclick = function () { save('اتحفظت المواعيد', this); };
    card.appendChild(bar);
    return card;
  }

  function drawStatus(body) {
    var d = S.cur, c = d.case, ci = statusIdx(c.status);
    var info = [['رقم الملف', c.fileNo, 1], ['رقم التليفون', c.phone, 1], ['الرقم القومي', c.nationalId, 1], ['ولي الأمر', c.guardian],
      ['الجهة', c.orgName || 'بدون جهة'], ['نوع الطرف', c.prosthesisType], ['المهندس المسؤول', c.engineer], ['تاريخ التسجيل', fmtDT(c.createdAt)]];
    body.innerHTML =
      '<div class="card" style="margin-bottom:16px"><div class="status-track">' + S.statuses.map(function (s, i) {
        return '<div class="st ' + (i < ci ? 'done' : i === ci ? 'cur' : '') + '"><span class="dot"></span>' + esc(s) + '</div>';
      }).join('') + '</div>' +
      (can('edit') ? '<div class="row"><select class="i" id="ns" style="width:auto">' + S.statuses.map(function (s) {
        return '<option value="' + esc(s) + '"' + (s === c.status ? ' selected' : '') + '>' + esc(s) + '</option>';
      }).join('') + '</select><input class="i" id="nn" placeholder="ملاحظة (اختياري)" style="flex:1;min-width:180px"><button class="btn primary" id="ss">تحديث الحالة</button></div>' : '') +
      '</div><div id="vcard"></div><div class="two-col' + (isStaff() ? '' : ' one') + '"><div class="card"><h2>بيانات العميل</h2><div class="grid2">' + info.map(function (r) {
        return '<div><div class="muted small">' + r[0] + '</div><div' + (r[2] ? ' class="ltr" style="text-align:start"' : '') + '>' + (esc(r[1]) || '—') + '</div></div>';
      }).join('') + '</div>' + (c.notes ? '<div style="margin-top:14px"><div class="muted small">ملاحظات</div><div style="white-space:pre-wrap">' + esc(c.notes) + '</div></div>' : '') +
      '</div>' + (isStaff() ? '<div class="card"><h2>سجل الحالة</h2><ul class="log">' + (d.log || []).map(function (l) {
        return '<li>' + chip(l.status) + '<div style="flex:1">' + (l.note ? esc(l.note) : '') + '<div class="when">' + esc(fmtDT(l.at)) + (l.by ? ' · ' + esc(l.by) : '') + '</div></div></li>';
      }).join('') + '</ul></div>' : '') + '</div>';
    $('#vcard').appendChild(visitsCard(c));
    if (can('edit')) $('#ss').onclick = function () {
      var btn = this; btn.disabled = true;
      api('setStatus', { id: c.id, status: $('#ns').value, note: $('#nn').value }).then(function (nd) {
        S.cur = nd; S.caseCache[nd.case.id] = nd; S.cases = null; toast('اتحدثت الحالة'); drawCase('status');
      }).catch(function (e) { toast(e.message, true); btn.disabled = false; });
    };
  }

  /* ======================= media ======================= */

  var uploading = [];

  function drawMedia(body) {
    var d = S.cur;
    body.innerHTML = (can('media') ?
      '<label class="dropzone" id="dz"><input type="file" id="fi" multiple accept="image/*,video/*,application/pdf" hidden>' +
      '<div style="font-size:28px">⬆️</div><b>ارفع صور أو فيديوهات</b><div class="small">اسحب الملفات هنا أو دوس للاختيار — من الموبايل تقدر تصور على طول</div></label>' : '') +
      (can('media') && d.case.orgId ? '<label class="chk newvis"><input type="checkbox" id="nvis"' + (S.newMediaHidden ? '' : ' checked') + '> الملفات الجديدة اللي هترفعها تظهر للجهة (' + esc(d.case.orgName || orgName(d.case.orgId)) + ')</label>' : '') +
      (can('media') ? '<div class="camrow"><button class="btn" id="camb">🎥 صوّر بالكاميرا (تختار الجودة)</button></div>' : '') +
      '<div class="uploads" id="ups"></div><div class="dlall-bar" id="dab"></div><div id="mg"></div>';
    if ($('#camb')) $('#camb').onclick = function () { openCamera(); };
    if ($('#nvis')) $('#nvis').onchange = function () { S.newMediaHidden = !this.checked; };
    drawDlAll();
    if (can('media')) {
      var dz = $('#dz');
      $('#fi').onchange = function () { queueUploads(Array.prototype.slice.call(this.files)); this.value = ''; };
      ['dragenter', 'dragover'].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('over'); }); });
      ['dragleave', 'drop'].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('over'); }); });
      dz.addEventListener('drop', function (e) { queueUploads(Array.prototype.slice.call(e.dataTransfer.files)); });
    }
    uploading.filter(function (u) { return u.caseId === d.case.id && !u.maintId; }).forEach(function (u) { $('#ups').appendChild(u.el); });
    drawMediaGrid();
  }

  /* ---------- download all photos & videos of this case as one ZIP ---------- */
  function dlAllList() { return caseMedia().filter(function (m) { return /^(image|video)\//.test(m.mime); }); }
  var dlAllBusy = null; // case id being zipped
  function drawDlAll() {
    var bar = $('#dab'); if (!bar || !S.cur) return;
    var list = dlAllList();
    if (!list.length) { bar.innerHTML = ''; return; }
    if (dlAllBusy === S.cur.case.id) return; // keep the progress already showing
    var size = list.reduce(function (a, m) { return a + (Number(m.size) || 0); }, 0);
    var ctl = orgVisCtl(), all = caseMedia(), nh = all.filter(function (m) { return m.orgVisible === false; }).length;
    var visHtml = ctl ? '<span class="sep"></span><span class="small">للجهة: <b>' + (all.length - nh) + '</b> ظاهر · <b>' + nh + '</b> مخفي</span>' +
      '<button class="btn sm" id="vsa"' + (nh ? '' : ' disabled') + '>👁 إظهار الكل</button><button class="btn sm" id="vha"' + (nh < all.length ? '' : ' disabled') + '>🚫 إخفاء الكل</button>' : '';
    bar.innerHTML = '<button class="btn" id="dla">⬇ تحميل كل الصور والفيديوهات</button><span class="muted small">' + list.length + (list.length > 2 && list.length < 11 ? ' ملفات' : ' ملف') + (size ? ' · ' + fmtSize(size) : '') + ' — بينزلوا في ملف ZIP واحد</span>' + visHtml;
    $('#dla').onclick = downloadAllMedia;
    if (ctl) [['#vsa', true], ['#vha', false]].forEach(function (x) {
      $(x[0]).onclick = function () {
        var b = this; if (!x[1] && !confirmInline(b, 'دوس تاني علشان تخفي الكل')) return;
        b.disabled = true;
        setMediaVis(caseMedia().map(function (m) { return m.id; }), x[1]).then(function () { toast(x[1] ? 'كل الصور والفيديوهات ظاهرة للجهة' : 'كل الصور والفيديوهات مخفية عن الجهة'); })
          .catch(function (e) { b.disabled = false; toast(e.message, true); });
      };
    });
  }
  function loadJSZip() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    return new Promise(function (res, rej) {
      var sc = document.createElement('script');
      sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
      sc.onload = function () { res(window.JSZip); };
      sc.onerror = function () { rej(new Error('مقدرتش أحمّل أداة الضغط، اتأكد من النت وجرب تاني')); };
      document.head.appendChild(sc);
    });
  }
  function downloadAllMedia() {
    var c = S.cur.case, list = dlAllList(), btn = $('#dla');
    if (!list.length || dlAllBusy) return;
    dlAllBusy = c.id; btn.disabled = true;
    var total = list.reduce(function (a, m) { return a + (Number(m.size) || 0); }, 0) || 1, doneBytes = 0, done = 0, used = {};
    function show(cur) {
      var b = $('#dla'); if (!b || dlAllBusy !== c.id) return;
      b.textContent = '⬇ بيتحمّل ' + done + '/' + list.length + ' · ' + Math.min(99, Math.round((doneBytes + cur) / total * 100)) + '%';
    }
    function uniq(name) {
      var n = String(name || 'file').replace(/[\\/:*?"<>|]/g, '_'), k = n, i = 1;
      while (used[k]) { var dot = n.lastIndexOf('.'); k = dot > 0 ? n.slice(0, dot) + ' (' + (++i) + ')' + n.slice(dot) : n + ' (' + (++i) + ')'; }
      used[k] = 1; return k;
    }
    show(0);
    loadJSZip().then(function (JSZip) {
      var zip = new JSZip(), q = list.slice();
      function worker() {
        var m = q.shift(); if (!m) return Promise.resolve();
        var sz = Number(m.size) || 0;
        return downloadDriveFile(m.fileId, function (p) { show(p * sz); }).then(function (blob) {
          zip.file(uniq(m.name), blob, { binary: true, date: m.at ? new Date(m.at) : new Date() });
          delete S.blobs[m.fileId]; // the zip holds it now; don't keep a second copy in memory
          done++; doneBytes += sz; show(0);
          return worker();
        });
      }
      return Promise.all([worker(), worker()]).then(function () {
        var b = $('#dla'); if (b && dlAllBusy === c.id) b.textContent = '⬇ بيجهّز الملف…';
        return zip.generateAsync({ type: 'blob', compression: 'STORE' });
      });
    }).then(function (blob) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (c.fileNo ? c.fileNo + ' - ' : '') + c.name + ' - صور وفيديوهات.zip';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
      toast('اتحمّل ✓');
    }).catch(function (e) { toast(e.message || 'حصلت مشكلة في التحميل', true); })
      .then(function () { dlAllBusy = null; drawDlAll(); });
  }

  // Case photos/videos (maintenance photos live in their own tab)
  function caseMedia() { return ((S.cur && S.cur.media) || []).filter(function (m) { return !m.maintId; }); }
  function maintMedia(mid, stage) { return ((S.cur && S.cur.media) || []).filter(function (m) { return m.maintId === mid && (m.stage || 'in') === stage; }); }

  // Photos/videos: staff choose which ones the case's organization sees
  function orgVisCtl() { return can('media') && S.cur && S.cur.case.orgId; }
  function setMediaVis(ids, vis) {
    return api('setMediaVisible', { ids: ids, visible: vis }).then(function () {
      S.cur.media.forEach(function (m) { if (ids.indexOf(m.id) >= 0) m.orgVisible = vis; });
      S.caseCache[S.cur.case.id] = S.cur;
      drawMediaGrid();
    });
  }

  function mediaTile(m, stamp) {
    var isV = /^video\//.test(m.mime), isP = m.mime === 'application/pdf';
    var th = S.thumbs[m.fileId], ctl = orgVisCtl(), hid = m.orgVisible === false;
    return '<div class="mitem' + (ctl && hid ? ' mhid' : '') + '" data-id="' + esc(m.id) + '">' +
      (ctl ? '<button type="button" class="mvis' + (hid ? ' off' : '') + '" data-vis="' + esc(m.id) + '" title="' + (hid ? 'مخفي عن الجهة · دوس علشان يظهر' : 'ظاهر للجهة · دوس علشان يتخفى') + '">' + (hid ? '🚫' : '👁') + '</button>' +
        (hid ? '<span class="mhid-l">مخفي عن الجهة</span>' : '') : '') +
      (th ? '<img src="' + th + '" alt="">' : '<div class="ph">' + (isV ? '🎬' : isP ? '📄' : '🖼️') + '</div>') +
      (isV ? '<div class="play"><span>▶</span></div>' : '') +
      '<div class="cap">' + (stamp ? esc(fmtDT(m.at)) + (m.by ? ' · ' + esc(m.by) : '') : esc(m.name)) + '</div></div>';
  }

  function bindTiles(el) {
    $$('.mitem', el).forEach(function (t) {
      t.onclick = function () {
        var byId = {}; S.cur.media.forEach(function (m) { byId[m.id] = m; });
        var gallery = $$('.mitem', el).map(function (x) { return byId[x.dataset.id]; }).filter(Boolean); // same order as on screen
        openViewer(byId[t.dataset.id], gallery);
      };
    });
    $$('[data-vis]', el).forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var m = S.cur.media.filter(function (x) { return x.id === b.dataset.vis; })[0]; if (!m) return;
        b.disabled = true;
        setMediaVis([m.id], m.orgVisible === false).then(function () { toast(m.orgVisible === false ? 'اتخفى عن الجهة' : 'بقى ظاهر للجهة'); })
          .catch(function (er) { b.disabled = false; toast(er.message, true); });
      };
    });
  }

  /* ---------- maintenance ---------- */
  var MAINT_ST = ['مستلم للصيانة', 'جاهز للتسليم', 'اتسلم للعميل'];
  var MAINT_CLS = { 'مستلم للصيانة': 'm-in', 'جاهز للتسليم': 'm-ready', 'اتسلم للعميل': 'm-done' };

  function drawMaint(body) {
    var d = S.cur, list = d.maint || [];
    body.innerHTML = (can('edit') ? '<div class="maint-top"><button class="btn primary" id="newMaint">+ استلام طرف للصيانة</button>' +
      '<p class="muted small">صوّر الطرف من كل الجهات وقت ما تستلمه، قبل أي شغل عليه. كل صورة بتتسجل بتاريخها ووقتها واسم اللي رفعها، فوقت التسليم يبقى واضح الطرف كان جاي إزاي.</p></div>' : '') +
      (list.length ? list.map(maintCard).join('') : '<div class="empty">لسه مفيش صيانة متسجلة للحالة دي</div>');
    if (can('edit')) $('#newMaint').onclick = function () { maintModal({}); };
    list.forEach(function (m) {
      var card = $('.maint[data-id="' + m.id + '"]', body);
      if (isStaff()) {
        $$('.m-cam', card).forEach(function (b) { b.onclick = function () { openCamera({ maintId: m.id, stage: b.dataset.stage }); }; });
        $$('input[type=file]', card).forEach(function (inp) {
          inp.onchange = function () { queueUploads(Array.prototype.slice.call(this.files), { maintId: m.id, stage: inp.dataset.stage }); this.value = ''; };
        });
        var ed = $('.m-edit', card); if (ed) ed.onclick = function () { maintModal(m); };
        $$('.m-st', card).forEach(function (b) {
          b.onclick = function () {
            var btn = this;
            if (b.dataset.st === MAINT_ST[2] && !maintMedia(m.id, 'in').length && !confirmInline(btn, 'مفيش صور استلام! دوس تاني للتأكيد')) return;
            btn.disabled = true;
            api('saveMaint', { maint: Object.assign({}, m, { caseId: d.case.id, status: b.dataset.st, deliveredAt: '' }) }).then(function (nd) {
              S.cur = nd; S.caseCache[nd.case.id] = nd; drawTabs('maint'); toast('اتحفظ');
            }).catch(function (e) { toast(e.message, true); btn.disabled = false; });
          };
        });
      }
      var del = $('.m-del', card);
      if (del) del.onclick = function () {
        openModal('مسح الصيانة', '<p>هتتمسح <b>صيانة ' + m.no + '</b> وكل صورها. ' + TRASH_NOTE() + ' متأكد؟</p>', [
          { label: 'أيوه امسح', cls: 'primary', onClick: function () { return api('deleteMaint', { id: m.id }).then(function (nd) { S.cur = nd; S.caseCache[nd.case.id] = nd; drawTabs('maint'); toast('اتمسحت'); }); } },
          { label: 'لأ' }
        ]);
      };
      uploading.filter(function (u) { return u.maintId === m.id; }).forEach(function (u) {
        var box = $('.mups[data-mid="' + m.id + '"][data-stage="' + u.stage + '"]', card); if (box) box.appendChild(u.el);
      });
    });
    drawMediaGrid();
  }

  function maintCard(m) {
    var inN = maintMedia(m.id, 'in').length;
    function stage(st, title, hint) {
      return '<div class="mstage"><div class="msh"><b>' + title + '</b><span class="n mcount" data-mid="' + esc(m.id) + '" data-stage="' + st + '">0</span>' +
        (can('media') ? '<label class="btn sm"><input type="file" multiple accept="image/*,video/*" data-stage="' + st + '" hidden>📁 ارفع</label><button class="btn sm m-cam" data-stage="' + st + '">🎥 كاميرا</button>' : '') + '</div>' +
        (hint ? '<div class="muted small">' + hint + '</div>' : '') +
        '<div class="uploads mups" data-mid="' + esc(m.id) + '" data-stage="' + st + '"></div><div class="mgal" data-mid="' + esc(m.id) + '" data-stage="' + st + '"></div></div>';
    }
    var next = m.status === MAINT_ST[0] ? MAINT_ST[1] : m.status === MAINT_ST[1] ? MAINT_ST[2] : null;
    return '<div class="card maint" data-id="' + esc(m.id) + '">' +
      '<div class="mhead"><span class="mic">🔧</span><div class="t"><b>صيانة ' + m.no + '</b><div class="muted small">استلام: <span class="ltr">' + esc(F.fmtDate(m.receivedAt)) + '</span>' +
      (m.deliveredAt ? ' · تسليم: <span class="ltr">' + esc(F.fmtDate(m.deliveredAt)) + '</span>' : '') + (m.by ? ' · ' + esc(m.by) : '') + '</div></div>' +
      '<span class="mpill ' + (MAINT_CLS[m.status] || '') + '">' + esc(m.status) + '</span></div>' +
      (!inN ? '<div class="mwarn">⚠️ لسه مفيش صور للطرف وقت الاستلام</div>' : '') +
      '<div class="grid2 mtext"><div><span class="lbl">المطلوب / شكوى العميل</span><p>' + (esc(m.complaint) || '<span class="muted">—</span>') + '</p></div>' +
      '<div><span class="lbl">حالة الطرف وقت الاستلام</span><p>' + (esc(m.condition) || '<span class="muted">—</span>') + '</p></div></div>' +
      stage('in', 'صور الطرف وقت الاستلام', 'من كل الجهات، وأي خدش أو كسر أو جزء ناقص من قريب') +
      stage('out', 'صور الطرف وقت التسليم', '') +
      ((can('edit') || can('del')) ? '<div class="row mact">' +
        (can('edit') && next ? '<button class="btn sm primary m-st" data-st="' + next + '">' + (next === MAINT_ST[1] ? 'جاهز للتسليم' : 'اتسلم للعميل') + '</button>' : '') +
        (can('edit') ? '<button class="btn sm m-edit">تعديل</button>' : '') +
        (can('del') ? '<button class="btn sm danger m-del">مسح</button>' : '') + '</div>' : '') +
      '</div>';
  }

  function maintModal(m) {
    var d = S.cur, isNew = !m.id;
    var body = h('<div style="display:grid;gap:12px">' +
      '<div class="grid2"><label class="f"><span>تاريخ الاستلام</span><input class="i ltr" type="date" name="receivedAt"></label>' +
      (isNew ? '' : '<label class="f"><span>الحالة</span><select class="i" name="status">' + MAINT_ST.map(function (s) { return '<option value="' + s + '">' + s + '</option>'; }).join('') + '</select></label>') + '</div>' +
      (isNew ? '' : '<label class="f"><span>تاريخ التسليم</span><input class="i ltr" type="date" name="deliveredAt"></label>') +
      '<label class="f"><span>المطلوب / شكوى العميل</span><textarea class="i" name="complaint" placeholder="مثلاً: القدم بتعمل صوت، السوكت واسع"></textarea></label>' +
      '<label class="f"><span>حالة الطرف وقت الاستلام</span><textarea class="i" name="condition" placeholder="اكتب أي خدش أو كسر أو جزء ناقص أو تالف"></textarea></label>' +
      (isNew ? '<p class="muted small">بعد الحفظ، صوّر الطرف وارفع الصور في «صور الطرف وقت الاستلام».</p>' : '') + '</div>');
    $('[name=receivedAt]', body).value = m.receivedAt || todayISO();
    $('[name=complaint]', body).value = m.complaint || '';
    $('[name=condition]', body).value = m.condition || '';
    if (!isNew) { $('[name=status]', body).value = m.status; $('[name=deliveredAt]', body).value = m.deliveredAt || ''; }
    openModal(isNew ? 'استلام طرف للصيانة' : 'تعديل الصيانة', body, [
      {
        label: 'حفظ', cls: 'primary', onClick: function () {
          var f = { id: m.id, caseId: d.case.id };
          $$('[name]', body).forEach(function (i) { f[i.name] = i.value; });
          if (isNew) f.status = MAINT_ST[0];
          return api('saveMaint', { maint: f }).then(function (nd) {
            S.cur = nd; S.caseCache[nd.case.id] = nd;
            history.replaceState(null, '', '#/case/' + nd.case.id + '/maint'); drawTabs('maint'); toast('اتحفظ');
          });
        }
      },
      { label: 'إلغاء' }
    ]);
  }

  function drawMediaGrid() {
    drawDlAll();
    var mg = $('#mg');
    if (mg) {
      var media = caseMedia();
      if (!media.length) mg.innerHTML = '<div class="empty">لسه مفيش صور أو فيديوهات في الفولدر ده</div>';
      else {
        var groups = {}, order = [];
        media.forEach(function (m) { var k = fmtDay(m.at); if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(m); });
        mg.innerHTML = order.map(function (k) {
          return '<div class="mday">' + esc(k) + '</div><div class="media-grid">' + groups[k].map(function (m) { return mediaTile(m); }).join('') + '</div>';
        }).join('');
        bindTiles(mg);
      }
    }
    $$('.mgal').forEach(function (g) {
      var list = maintMedia(g.dataset.mid, g.dataset.stage);
      g.innerHTML = list.length ? '<div class="media-grid">' + list.map(function (m) { return mediaTile(m, true); }).join('') + '</div>'
        : '<div class="muted small mnone">' + (g.dataset.stage === 'in' ? 'لسه مفيش صور للطرف وقت الاستلام' : 'لسه مفيش صور وقت التسليم') + '</div>';
      bindTiles(g);
      var n = $('.mcount[data-mid="' + g.dataset.mid + '"][data-stage="' + g.dataset.stage + '"]'); if (n) n.textContent = list.length;
      if (g.dataset.stage === 'in') { var card = g.closest('.maint'), w = card && $('.mwarn', card); if (w) w.style.display = list.length ? 'none' : ''; }
    });
    loadThumbs();
  }

  var thumbBusy = false, thumbTried = {};
  function loadThumbs() {
    if (thumbBusy || !S.cur) return;
    var need = S.cur.media.filter(function (m) { return !S.thumbs[m.fileId] && !thumbTried[m.fileId] && /^(image|video)\//.test(m.mime); })
      .slice(0, 20).map(function (m) { return m.fileId; });
    if (!need.length) return;
    thumbBusy = true;
    var caseId = S.cur.case.id;
    need.forEach(function (id) { thumbTried[id] = true; });
    api('thumbs', { caseId: caseId, fileIds: need }).then(function (map) {
      thumbBusy = false;
      Object.keys(map || {}).forEach(function (k) { S.thumbs[k] = map[k]; });
      if (S.cur && S.cur.case.id === caseId) { drawMediaGrid(); }
    }).catch(function () { thumbBusy = false; });
  }

  /* ---------- in-app camera with quality settings ---------- */
  var CAM_Q = [
    { k: 'sd', label: 'عادية · 720p', w: 1280, h: 720, vbps: 2500000 },
    { k: 'hd', label: 'عالية · 1080p', w: 1920, h: 1080, vbps: 6000000 },
    { k: '4k', label: 'أعلى جودة · 4K', w: 3840, h: 2160, vbps: 16000000 }
  ];
  function camPrefs() {
    var p = { q: 'hd', facing: 'environment', mode: 'photo', audio: true, save: true, up: 'small' };
    try { Object.assign(p, JSON.parse(localStorage.getItem('qudraCam') || '{}')); } catch (e) { }
    return p;
  }
  function camSave(p) { try { localStorage.setItem('qudraCam', JSON.stringify(p)); } catch (e) { } }
  function camStamp() {
    var d = new Date(), z = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '_' + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds());
  }
  function recMime() {
    if (!window.MediaRecorder) return '';
    var c = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    for (var i = 0; i < c.length; i++) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(c[i])) return c[i];
    return '';
  }

  // a lighter copy for the portal (saves Drive space): photos ≤ 2048px, JPEG 0.82
  function shrinkPhoto(blob) {
    return new Promise(function (res) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () {
        var k = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement('canvas');
        cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
        cv.toBlob(function (b) { res(b && b.size < blob.size ? b : blob); }, 'image/jpeg', 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); res(blob); };
      img.src = url;
    });
  }
  function asFile(blob, name) { try { return new File([blob], name, { type: blob.type }); } catch (e) { blob.name = name; return blob; } }
  // keeps the full-quality copies on the phone: share sheet → "Save to Photos" (iPhone/Android), or a download elsewhere
  function saveToDevice(files) {
    if (navigator.canShare && navigator.share && navigator.canShare({ files: files })) return navigator.share({ files: files });
    files.forEach(function (f, i) {
      setTimeout(function () { var a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); }, i * 400);
    });
    return Promise.resolve();
  }

  // falls back to the phone's own camera app (its own quality settings)
  function nativeCamera(extra, mode) {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = mode === 'video' ? 'video/*' : 'image/*'; inp.setAttribute('capture', 'environment');
    inp.style.display = 'none'; document.body.appendChild(inp);
    inp.onchange = function () { if (inp.files.length && S.cur) queueUploads(Array.prototype.slice.call(inp.files), extra); inp.remove(); };
    inp.click();
  }

  function openCamera(extra) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('المتصفح ده مش بيدعم الكاميرا من جوه البورتال، هفتحلك كاميرا الموبايل', true); nativeCamera(extra, camPrefs().mode); return; }
    var p = camPrefs(), stream = null, rec = null, rec2 = null, chunks = [], recT0 = 0, timer = null, shots = [], torchOn = false, busy = false;
    var ov = h('<div class="cam">' +
      '<div class="cam-top"><button class="cam-ic" data-a="close" title="قفل">✕</button>' +
      '<div class="cam-seg" data-g="mode"><button data-v="photo">📷 صورة</button><button data-v="video">🎥 فيديو</button></div>' +
      '<button class="cam-ic" data-a="set" title="الإعدادات">⚙️</button></div>' +
      '<div class="cam-set" hidden><b>إعدادات الكاميرا</b>' +
      '<div class="cam-lbl">الجودة</div><div class="cam-seg col" data-g="q">' + CAM_Q.map(function (q) { return '<button data-v="' + q.k + '">' + q.label + '</button>'; }).join('') + '</div>' +
      '<div class="cam-lbl">الكاميرا</div><div class="cam-seg" data-g="facing"><button data-v="environment">الخلفية</button><button data-v="user">الأمامية</button></div>' +
      '<label class="cam-chk"><input type="checkbox" data-a="audio"> تسجيل الصوت مع الفيديو</label>' +
      '<div class="cam-lbl">اللي بيترفع على البورتال</div><div class="cam-seg" data-g="up"><button data-v="small">نسخة مضغوطة</button><button data-v="orig">نفس الجودة</button></div>' +
      '<label class="cam-chk"><input type="checkbox" data-a="save"> احفظ نسخة بالجودة الكاملة على الموبايل</label>' +
      '<div class="cam-info small"></div><button class="btn sm" data-a="native">📱 افتح كاميرا الموبايل بدل كده</button></div>' +
      '<div class="cam-stage"><div class="cam-rec" hidden>● <span>00:00</span></div><div class="cam-msg" hidden></div></div>' +
      '<div class="cam-bot"><div class="cam-tray"></div>' +
      '<div class="cam-ctl"><button class="cam-ic" data-a="torch" title="الفلاش" hidden>🔦</button>' +
      '<button class="cam-shot" data-a="shot" title="صوّر"><i></i></button>' +
      '<button class="cam-ic" data-a="flip" title="قلب الكاميرا">🔄</button></div>' +
      '<button class="btn primary cam-up" data-a="up" disabled>⬆ ارفع</button></div></div>');
    var info = $('.cam-info', ov), msg = $('.cam-msg', ov), video = document.createElement('video');
    // iOS Safari only plays a live camera inline when these are set as properties, not just attributes
    video.muted = true; video.defaultMuted = true; video.autoplay = true; video.playsInline = true;
    video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', ''); video.setAttribute('autoplay', '');
    $('.cam-stage', ov).insertBefore(video, $('.cam-stage', ov).firstChild);
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';

    function seg() {
      $$('.cam-seg', ov).forEach(function (g) {
        $$('button', g).forEach(function (b) { b.classList.toggle('on', String(p[g.dataset.g]) === b.dataset.v); });
      });
      $('[data-a=audio]', ov).checked = !!p.audio; $('[data-a=save]', ov).checked = !!p.save;
      ov.classList.toggle('vid', p.mode === 'video');
    }
    function qual() { return CAM_Q.filter(function (q) { return q.k === p.q; })[0] || CAM_Q[1]; }
    function stop() { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    function track() { return stream && stream.getVideoTracks()[0]; }
    function start() {
      stop(); msg.hidden = true;
      var q = qual();
      var c = { video: { facingMode: { ideal: p.facing }, width: { ideal: q.w }, height: { ideal: q.h } }, audio: p.mode === 'video' && p.audio };
      var gum = function (cc) { return navigator.mediaDevices.getUserMedia(cc); };
      var tries = [c, { video: { facingMode: p.facing, width: { ideal: q.w } }, audio: c.audio }, { video: { facingMode: p.facing }, audio: c.audio }, { video: true, audio: c.audio }];
      var attempt = function (i, last) {
        if (i >= tries.length) return Promise.reject(last);
        return gum(tries[i]).catch(function (e) {
          if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) {
            if (tries[i].audio) { tries.forEach(function (t) { t.audio = false; }); toast('مقدرتش أفتح المايك، الفيديو هيتسجل من غير صوت', true); return attempt(i, e); }
            throw e;
          }
          return attempt(i + 1, e);
        });
      };
      return attempt(0).then(function (s) {
        stream = s; video.srcObject = s;
        var pl = video.play(); if (pl && pl.catch) pl.catch(function () { tapToPlay(); });
        setTimeout(function () { if (stream === s && !video.videoWidth) tapToPlay(); }, 2500);
        var t = track(), st = t.getSettings ? t.getSettings() : {}, caps = t.getCapabilities ? t.getCapabilities() : {};
        var w = st.width || 0, hh = st.height || 0, big = Math.max(w, hh), small = Math.min(w, hh);
        info.innerHTML = w ? 'الكاميرا شغالة على <b class="ltr">' + big + '×' + small + '</b>' + (big < Math.max(q.w, q.h) ? ' — دي أعلى جودة الكاميرا دي بتدعمها' : '') : '';
        $('[data-a=torch]', ov).hidden = !caps.torch; torchOn = false;
        video.classList.toggle('mirror', p.facing === 'user');
      }).catch(function (e) {
        msg.hidden = false;
        var why = e && e.name === 'NotAllowedError' ? 'المتصفح رافض يدّي البورتال الكاميرا. في الآيفون: الإعدادات ← Safari (أو Chrome/Brave) ← الكاميرا ← اسمح، أو دوس «aA» جنب العنوان ← إعدادات الموقع ← الكاميرا ← سماح.'
          : e && e.name === 'NotReadableError' ? 'الكاميرا مشغولة في برنامج تاني، اقفله وجرب تاني.'
          : 'مقدرتش أفتح الكاميرا (' + (e && (e.name || e.message) || e) + ').';
        msg.innerHTML = '<div>' + esc(why) + '</div><div class="row" style="justify-content:center;margin-top:10px;gap:8px;flex-wrap:wrap"><button class="btn sm" data-a="retry">🔁 جرب تاني</button><button class="btn sm primary" data-a="native">📱 افتح كاميرا الموبايل</button></div>';
      });
    }
    function tapToPlay() {
      if (video.videoWidth && !video.paused) return;
      msg.hidden = false;
      msg.innerHTML = '<button class="btn primary" data-a="play">▶ دوس هنا لتشغيل الكاميرا</button>';
    }
    function addShot(blob, name, small) {
      var url = URL.createObjectURL(blob), file = asFile(blob, name);
      // small: a lighter blob (or promise of one) to upload; the full-quality file stays for the phone
      var s = { file: file, url: url, small: Promise.resolve(small || blob).then(function (b) { return b === blob ? file : asFile(b, name); }) };
      shots.push(s);
      var el = h('<div class="cam-th">' + (/^video/.test(blob.type) ? '<video src="' + url + '" muted playsinline></video><span>🎥</span>' : '<img src="' + url + '">') + '<button title="شيل">✕</button></div>');
      $('button', el).onclick = function () { URL.revokeObjectURL(url); shots.splice(shots.indexOf(s), 1); el.remove(); upBtn(); };
      $('.cam-tray', ov).appendChild(el); el.scrollIntoView({ inline: 'end', block: 'nearest' });
      upBtn();
    }
    function upBtn() { var b = $('[data-a=up]', ov); b.disabled = !shots.length || !!rec; b.textContent = '⬆ ارفع' + (shots.length ? ' (' + shots.length + ')' : ''); }
    function photo() {
      var t = track(); if (!t || busy) return;
      busy = true; ov.classList.add('flash'); setTimeout(function () { ov.classList.remove('flash'); }, 150);
      var name = 'IMG_' + camStamp() + '.jpg';
      var viaCanvas = function () {
        var cv = document.createElement('canvas'); cv.width = video.videoWidth; cv.height = video.videoHeight;
        cv.getContext('2d').drawImage(video, 0, 0);
        return new Promise(function (res) { cv.toBlob(res, 'image/jpeg', 0.95); });
      };
      var pr = window.ImageCapture ? new ImageCapture(t).takePhoto().catch(viaCanvas) : viaCanvas();
      pr.then(function (b) { busy = false; if (b) addShot(b, name, p.up === 'small' ? shrinkPhoto(b) : null); }).catch(function (e) { busy = false; toast('مقدرتش أصوّر: ' + e.message, true); });
    }
    function recStart() {
      if (!stream || !window.MediaRecorder) { toast('المتصفح ده مش بيدعم تسجيل الفيديو من جوه البورتال', true); return; }
      var mt = recMime(), opt = { videoBitsPerSecond: qual().vbps };
      if (mt) opt.mimeType = mt;
      try { rec = new MediaRecorder(stream, opt); } catch (e) { rec = new MediaRecorder(stream); }
      chunks = []; var chunks2 = [], pending = 1;
      // second, low-bitrate recorder of the same camera = the light copy that goes to the portal
      rec2 = null;
      if (p.up === 'small') {
        var opt2 = { videoBitsPerSecond: p.q === '4k' ? 2500000 : 1500000, audioBitsPerSecond: 64000 }; if (mt) opt2.mimeType = mt;
        try { rec2 = new MediaRecorder(stream, opt2); rec2.ondataavailable = function (e) { if (e.data && e.data.size) chunks2.push(e.data); }; pending = 2; } catch (e) { rec2 = null; }
      }
      var name = 'VID_' + camStamp();
      function finish() {
        if (--pending > 0) return;
        var type = (rec.mimeType || mt || 'video/webm').split(';')[0], ext = /mp4/.test(type) ? 'mp4' : 'webm';
        var b = new Blob(chunks, { type: type }), b2 = chunks2.length ? new Blob(chunks2, { type: type }) : null;
        rec = null; rec2 = null; chunks = [];
        ov.classList.remove('recording'); $('.cam-rec', ov).hidden = true; clearInterval(timer);
        // use the light copy only if it really came out smaller
        if (b.size) addShot(b, name + '.' + ext, b2 && b2.size && b2.size < b.size * 0.8 ? b2 : null); else upBtn();
      }
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = finish;
      if (rec2) { rec2.onstop = finish; try { rec2.start(1000); } catch (e) { rec2 = null; pending = 1; } }
      rec.start(1000); recT0 = Date.now();
      ov.classList.add('recording'); $('.cam-rec', ov).hidden = false; upBtn();
      timer = setInterval(function () {
        var s = Math.floor((Date.now() - recT0) / 1000);
        $('.cam-rec span', ov).textContent = (s < 600 ? '0' : '') + Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
      }, 500);
    }
    function close(force) {
      if (rec) { toast('وقّف التسجيل الأول', true); return; }
      if (shots.filter(function (s) { return !s.sent; }).length && !force) { var b = $('[data-a=close]', ov); if (!confirmInline(b, '✕ تاني')) { toast('عندك ' + shots.length + ' لسه مترفعوش — دوس ✕ تاني علشان تقفل من غير رفع'); return; } }
      stop(); clearInterval(timer);
      shots.forEach(function (s) { URL.revokeObjectURL(s.url); });
      ov.remove(); document.body.style.overflow = '';
    }

    ov.addEventListener('click', function (e) {
      var sb = e.target.closest('.cam-seg button');
      if (sb) {
        if (rec) return toast('وقّف التسجيل الأول', true);
        var g = sb.parentNode.dataset.g, old = p[g]; p[g] = sb.dataset.v; camSave(p); seg();
        if (old !== p[g] && (g === 'q' || g === 'facing' || (g === 'mode' && p.audio))) start();
        return;
      }
      var a = e.target.closest('[data-a]'); if (!a) return;
      var act = a.dataset.a;
      if (act === 'close') close();
      else if (act === 'set') $('.cam-set', ov).hidden = !$('.cam-set', ov).hidden;
      else if (act === 'play') { msg.hidden = true; video.play().catch(function () { tapToPlay(); }); }
      else if (act === 'retry') start();
      else if (act === 'native') { if (shots.length) { toast('ارفع اللي صورته الأول', true); return; } var ex = extra, md = p.mode; close(true); nativeCamera(ex, md); }
      else if (act === 'flip') { if (rec) return; p.facing = p.facing === 'user' ? 'environment' : 'user'; camSave(p); seg(); start(); }
      else if (act === 'torch') { var t = track(); torchOn = !torchOn; t.applyConstraints({ advanced: [{ torch: torchOn }] }).catch(function () { }); a.classList.toggle('on', torchOn); }
      else if (act === 'shot') { if (p.mode === 'photo') photo(); else if (rec) { if (rec2) rec2.stop(); rec.stop(); } else recStart(); }
      else if (act === 'up') {
        if (!shots.length) return;
        if (!S.cur) { toast('افتح الحالة الأول', true); return; }
        var batch = shots.filter(function (s) { return !s.sent; }), full = shots.map(function (s) { return s.file; });
        // the share sheet has to open straight from the tap, before anything else waits
        var saving = p.save && !shots.saved ? saveToDevice(full) : null;
        if (batch.length) {
          batch.forEach(function (s) { s.sent = true; });
          Promise.all(batch.map(function (s) { return s.small; })).then(function (fs) { queueUploads(fs, extra); });
          toast('بيترفع ' + batch.length + (batch.length > 2 && batch.length < 11 ? ' ملفات' : ' ملف'));
        }
        if (!saving) return close(true);
        a.disabled = true;
        saving.then(function () { shots.saved = true; close(true); }, function () {
          a.disabled = false; a.textContent = '💾 احفظ على الموبايل (' + shots.length + ')';
          toast('اترفعوا على البورتال، بس ماتحفظوش على الموبايل — دوس «💾 احفظ على الموبايل» تاني أو ✕ للقفل', true);
        });
      }
    });
    $('[data-a=audio]', ov).onchange = function () { p.audio = this.checked; camSave(p); if (p.mode === 'video') start(); };
    $('[data-a=save]', ov).onchange = function () { p.save = this.checked; camSave(p); };
    seg(); start();
  }

  function queueUploads(files, extra) {
    var caseId = S.cur.case.id;
    extra = extra || {};
    files.forEach(function (file) {
      var u = { caseId: caseId, maintId: extra.maintId || '', stage: extra.stage || '', file: file, orgVisible: !S.newMediaHidden, el: h('<div class="up"><div class="row"><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(file.name) +
        '</span><span class="muted st">في الانتظار · ' + fmtSize(file.size) + '</span></div><div class="bar"><i></i></div></div>') };
      uploading.push(u);
      var ups = u.maintId ? $('.mups[data-mid="' + u.maintId + '"][data-stage="' + u.stage + '"]') : $('#ups');
      if (ups && S.cur && S.cur.case.id === caseId) ups.appendChild(u.el);
    });
    pumpUploads();
  }

  var pumping = false;
  function pumpUploads() {
    if (pumping) return;
    var u = uploading.filter(function (x) { return !x.started; })[0];
    if (!u) return;
    pumping = true; u.started = true;
    uploadOne(u).then(function () { pumping = false; pumpUploads(); }, function () { pumping = false; pumpUploads(); });
  }

  function readB64(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(',')[1] || ''); };
      r.onerror = function () { rej(r.error); };
      r.readAsDataURL(blob);
    });
  }

  function uploadOne(u) {
    var file = u.file, st = $('.st', u.el), bar = $('.bar i', u.el);
    var mime = file.type || 'application/octet-stream';
    st.textContent = 'بيترفع… 0%';
    return api('uploadInit', { caseId: u.caseId, orgVisible: u.orgVisible, maintId: u.maintId || undefined, stage: u.stage || undefined, name: file.name, mime: mime, size: file.size }).then(function (r) {
      var start = 0;
      function next() {
        var end = Math.min(file.size, start + CHUNK);
        return readB64(file.slice(start, end)).then(function (b64) {
          return retry(function () { return api('uploadChunk', { uploadId: r.uploadId, start: start, b64: b64 }); }, 3);
        }).then(function (res) {
          start = end;
          var pct = Math.round(start / file.size * 100);
          bar.style.width = pct + '%'; st.textContent = 'بيترفع… ' + pct + '%';
          if (res.done) return res.media;
          return next();
        });
      }
      return next();
    }).then(function (media) {
      st.textContent = 'اترفع ✓';
      if (/^image\//.test(mime)) {
        makeLocalThumb(file).then(function (t) { if (t) { S.thumbs[media.fileId] = t; drawMediaGrid(); } });
      }
      if (S.cur && S.cur.case.id === u.caseId) {
        S.cur.media.unshift(media);
        drawMediaGrid();
        var n = $('#tabs button[data-t=media] .n'); if (n) n.textContent = caseMedia().length;
      }
      S.cases = null;
      setTimeout(function () { u.el.remove(); uploading.splice(uploading.indexOf(u), 1); }, 2500);
    }).catch(function (e) {
      u.el.classList.add('err'); st.textContent = 'فشل: ' + e.message;
      var again = h('<button class="btn sm" style="margin-top:6px">جرب تاني</button>');
      again.onclick = function () { again.remove(); u.el.classList.remove('err'); u.started = false; bar.style.width = '0'; pumpUploads(); };
      u.el.appendChild(again);
      throw e;
    });
  }

  function retry(fn, n) {
    return fn().catch(function (e) {
      if (n <= 1 || e.code === 'upload_expired' || e.code === 'forbidden') throw e;
      return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return retry(fn, n - 1); });
    });
  }

  function makeLocalThumb(file) {
    return new Promise(function (res) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var s = 320 / Math.max(img.width, img.height), cv = document.createElement('canvas');
        cv.width = Math.round(img.width * Math.min(1, s)); cv.height = Math.round(img.height * Math.min(1, s));
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url); res(cv.toDataURL('image/jpeg', .8));
      };
      img.onerror = function () { URL.revokeObjectURL(url); res(null); };
      img.src = url;
    });
  }

  function downloadDriveFile(fileId, onProgress) {
    if (S.blobs[fileId]) return Promise.resolve(S.blobs[fileId]);
    var parts = [], mime = 'application/octet-stream', total = 0, start = 0;
    function next() {
      return retry(function () { return api('fileChunk', { fileId: fileId, start: start, length: CHUNK }); }, 3).then(function (r) {
        mime = r.mime || mime; total = r.total;
        var bin = atob(r.b64), arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        parts.push(arr); start += arr.length;
        if (onProgress) onProgress(total ? start / total : 1);
        if (arr.length && start < total) return next();
        var blob = new Blob(parts, { type: mime });
        S.blobs[fileId] = blob;
        return blob;
      });
    }
    return next();
  }

  // Names admins pick from when renaming a photo/video (they can still type another one)
  var MEDIA_NAMES = ['first fitting sheet', 'assessment sheet', 'measurement sheet', 'follow up sheet', 'ready to go home sheet'];

  // Photo/video viewer. Arrow keys (and the ‹ › buttons, or a swipe on the phone) move to the next/previous item of the same gallery.
  function openViewer(m, list) {
    if (!m) return;
    list = list && list.length ? list : [m];
    var idx = Math.max(0, list.indexOf(m)), token = 0;
    var v = h('<div class="viewer"><div class="vbar"><span class="nm"></span><span class="vpos" dir="ltr"></span>' +
      '<a class="dl hidden">تحميل</a>' +
      (can('media') ? '<button class="ren">✎ تغيير الاسم</button>' : '') +
      (orgVisCtl() ? '<button class="vis"></button>' : '') +
      (can('del') ? '<button class="del">مسح</button>' : '') + '<button class="x">إغلاق ✕</button></div>' +
      '<div class="vstage"><button class="vnav vprev" title="السابق">‹</button><div class="vbody"></div><button class="vnav vnext" title="التالي">›</button></div></div>');
    document.body.appendChild(v);
    var urls = [];
    function cur() { return list[idx]; }
    function close() { v.remove(); urls.forEach(URL.revokeObjectURL); document.removeEventListener('keydown', onKey); }
    function rtl() { return (document.documentElement.dir || getComputedStyle(document.documentElement).direction) === 'rtl'; }
    function go(step) {
      if (list.length < 2) return;
      var n = idx + step; if (n < 0 || n >= list.length) return;
      idx = n; show();
    }
    function onKey(e) {
      if ($('.modal-bg')) return; // typing in the rename box
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(rtl() ? 1 : -1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(rtl() ? -1 : 1); }
    }
    document.addEventListener('keydown', onKey);
    $('.x', v).onclick = close;
    // in Arabic the next item is to the left, in English to the right
    $('.vprev', v).onclick = function () { go(-1); };
    $('.vnext', v).onclick = function () { go(1); };
    var sx = null;
    $('.vbody', v).addEventListener('touchstart', function (e) { sx = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    $('.vbody', v).addEventListener('touchend', function (e) {
      if (sx === null) return;
      var dx = e.changedTouches[0].clientX - sx; sx = null;
      if (Math.abs(dx) > 50) go((dx < 0) === rtl() ? 1 : -1);
    });
    function bar() {
      var x = cur();
      $('.nm', v).textContent = x.name + ' · ' + fmtSize(x.size);
      $('.vpos', v).textContent = list.length > 1 ? (idx + 1) + ' / ' + list.length : '';
      var vb = $('.vis', v); if (vb) vb.textContent = x.orgVisible === false ? '🚫 مخفي عن الجهة' : '👁 ظاهر للجهة';
      $('.vprev', v).disabled = idx === 0; $('.vnext', v).disabled = idx === list.length - 1;
      $('.vprev', v).hidden = $('.vnext', v).hidden = list.length < 2;
    }
    function show() {
      var x = cur(), my = ++token, bodyEl = $('.vbody', v), dl = $('.dl', v);
      bar();
      dl.classList.add('hidden'); dl.setAttribute('download', x.name);
      bodyEl.innerHTML = '<div class="loading">بيتحمّل…<div class="bar"><i></i></div></div>';
      downloadDriveFile(x.fileId, function (p) { if (my !== token) return; var b = $('.loading .bar i', v); if (b) b.style.width = Math.round(p * 100) + '%'; }).then(function (blob) {
        if (my !== token) return;
        var url = URL.createObjectURL(blob); urls.push(url);
        dl.href = url; dl.classList.remove('hidden');
        if (/^video\//.test(x.mime)) bodyEl.innerHTML = '<video controls autoplay playsinline src="' + url + '"></video>';
        else if (/^image\//.test(x.mime)) bodyEl.innerHTML = '<img src="' + url + '" alt="">';
        else if (x.mime === 'application/pdf') bodyEl.innerHTML = '<iframe src="' + url + '"></iframe>';
        else bodyEl.innerHTML = '<div class="loading">الملف جاهز، دوس تحميل</div>';
        // get the neighbours ready so moving is instant (small files only)
        [list[idx + 1], list[idx - 1]].forEach(function (n) { if (n && Number(n.size) < 15 * 1024 * 1024) downloadDriveFile(n.fileId).catch(function () {}); });
      }).catch(function (e) { if (my === token) bodyEl.innerHTML = '<div class="loading">' + esc(e.message) + '</div>'; });
    }
    if ($('.ren', v)) $('.ren', v).onclick = function () {
      var x = cur(), dot = x.name.lastIndexOf('.'), base = dot > 0 ? x.name.slice(0, dot) : x.name;
      var stem = base.replace(/ \d+$/, ''), known = MEDIA_NAMES.indexOf(stem) >= 0;
      var body = h('<div><label class="f"><span>الاسم الجديد</span><select class="i" name="pick">' +
        MEDIA_NAMES.map(function (n) { return '<option value="' + esc(n) + '"' + (n === stem ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') +
        '<option value="__other">✎ اسم تاني…</option></select></label>' +
        '<label class="f" id="nmo" style="display:none"><span>اكتب الاسم</span><input class="i" name="nm"></label>' +
        '<p class="muted small">الامتداد (زي .jpg أو .mp4) بيفضل زي ما هو لوحده. لو الاسم ده متاخد في نفس الحالة بيتزود جنبه رقم (2، 3…).</p></div>');
      $('[name=nm]', body).value = known ? '' : base;
      if (!known) $('[name=pick]', body).value = MEDIA_NAMES[0];
      $('[name=pick]', body).onchange = function () { var o = this.value === '__other'; $('#nmo', body).style.display = o ? '' : 'none'; if (o) $('[name=nm]', body).focus(); };
      openModal('تغيير اسم الملف', body, [
        { label: 'حفظ', cls: 'primary', onClick: function () {
          var pick = $('[name=pick]', body).value;
          return api('renameMedia', { id: x.id, name: pick === '__other' ? $('[name=nm]', body).value : pick }).then(function (r) {
            S.cur.media.forEach(function (y) { if (y.id === x.id) y.name = r.name; });
            x.name = r.name; bar(); $('.dl', v).setAttribute('download', r.name);
            drawMediaGrid(); toast('اتغير الاسم ✓');
          });
        } },
        { label: 'إلغاء' }
      ]);
      setTimeout(function () { $('[name=pick]', body).focus(); }, 50);
    };
    if ($('.vis', v)) $('.vis', v).onclick = function () {
      var b = this, x = cur(); b.disabled = true;
      setMediaVis([x.id], x.orgVisible === false).then(function () { b.disabled = false; bar(); })
        .catch(function (e) { b.disabled = false; toast(e.message, true); });
    };
    if (can('del')) $('.del', v).onclick = function () {
      if (!confirmInline(this, 'متأكد؟ دوس تاني للمسح')) return;
      var x = cur();
      api('deleteMedia', { id: x.id }).then(function () {
        S.cur.media = S.cur.media.filter(function (y) { return y.id !== x.id; });
        list = list.filter(function (y) { return y.id !== x.id; });
        drawMediaGrid(); toast('اتمسح');
        var n = $('#tabs button[data-t=media] .n'); if (n) n.textContent = caseMedia().length;
        if (!list.length) close(); else { idx = Math.min(idx, list.length - 1); show(); }
      }).catch(function (e) { toast(e.message, true); });
    };
    show();
  }

  function confirmInline(btn, msg) {
    if (btn.dataset.armed) return true;
    btn.dataset.armed = '1'; var old = btn.textContent; btn.textContent = msg;
    setTimeout(function () { delete btn.dataset.armed; btn.textContent = old; }, 3000);
    return false;
  }

  /* ======================= documents list ======================= */

  function docSummary(d) {
    var x = d.data || {};
    if (d.type === 'receipt') return 'مدفوع ' + F.fmtMoney(x.paid || 0) + ' جنيه' + (x.remaining ? ' · متبقي ' + F.fmtMoney(x.remaining) : '') + (x.date ? ' · ' + F.fmtDate(x.date) : '');
    if (d.type === 'report' && x.status !== 'done') return (x.note ? x.note + ' · ' : '') + 'اتطلب ' + F.fmtDate(String(d.at || '').slice(0, 10));
    if (d.type === 'report') { var n = 0; F.REPORT_SECTIONS.forEach(function (s) { n += ((x.sections || {})[s[0]] || []).filter(function (t) { return String(t || '').trim(); }).length; }); return (x.date ? F.fmtDate(x.date) + ' · ' : '') + n + ' نقطة'; }
    if (d.type === 'spec') return 'توصيف بتاريخ ' + F.fmtDate(x.date) + ' · للعرض والطباعة بس';
    if (d.type === 'warranty') return (x.periodText ? 'ضمان ' + x.periodText : '') + (x.validUntil ? ' · لحد ' + F.fmtDate(x.validUntil) : '');
    return x.date ? 'تاريخ الاستلام ' + F.fmtDate(x.date) : '';
  }

  function drawDocs(body) {
    var d = S.cur;
    var paid = 0, lastTotal = 0;
    d.docs.filter(function (x) { return x.type === 'receipt'; }).forEach(function (x) { paid += Number(x.data.paid) || 0; });
    var rec = d.docs.filter(function (x) { return x.type === 'receipt'; })[0];
    if (rec) lastTotal = Number(rec.data.total) || 0;
    body.innerHTML = (can('edit') ? '<div class="doc-new">' + ['delivery', 'warranty', 'receipt'].map(function (t) {
      var sub = t === 'receipt' ? 'رقم الإيصال بيطلع أوتوماتيك' : t === 'warranty' ? 'رقم الكارت وتاريخ الانتهاء أوتوماتيك' : 'بيانات العميل متملية جاهزة';
      return '<button data-t="' + t + '"><span class="ic">' + DOC_ICON[t] + '</span><span><b>' + F.FORMS[t].title + ' جديد</b><small>' + sub + '</small></span></button>';
    }).join('') + '</div>' : '') +
      (rec ? '<div class="card row" style="margin-bottom:14px"><span>إجمالي المدفوع: <b>' + F.fmtMoney(paid) + '</b> جنيه</span>' +
        (lastTotal ? '<span class="muted">· الإجمالي حسب آخر إيصال: ' + F.fmtMoney(lastTotal) + ' · المتبقي: <b>' + F.fmtMoney(Math.max(0, lastTotal - paid)) + '</b></span>' : '') + '</div>' : '') +
      (d.docs.some(function (x) { return x.type !== 'report'; }) ? '<div class="doc-list">' + d.docs.filter(function (x) { return x.type !== 'report'; }).map(function (x) {
        return '<div class="doc-row" data-id="' + esc(x.id) + '"><span class="ic">' + DOC_ICON[x.type] + '</span><div style="flex:1;min-width:180px"><div class="nm">' +
          esc(F.FORMS[x.type].title) + ' <span class="ltr muted small">' + esc(x.number) + '</span>' +
          (isStaff() && d.case.orgId && x.orgVisible === false ? ' ' + visChip(false) : '') +
          '</div><div class="muted small">' + esc(docSummary(x)) + '</div></div>' +
          '<div class="muted small">' + esc(fmtDT(x.at)) + (x.by ? ' · ' + esc(x.by) : '') + '</div></div>';
      }).join('') + '</div>' : '<div class="empty">لسه مفيش نماذج للحالة دي</div>');
    $$('.doc-new button', body).forEach(function (b) { b.onclick = function () { location.hash = '#/case/' + d.case.id + '/new/' + b.dataset.t; }; });
    $$('.doc-row', body).forEach(function (r) { r.onclick = function () { location.hash = '#/case/' + d.case.id + '/doc/' + r.dataset.id; }; });
  }

  // «Report» tab inside a case: an employee asks for a report; users with the «تقارير» role fill it in from the Reports tab.
  // Once filled, everyone on the case's side sees it read-only. Organizations never see it.
  function drawReports(body) {
    var d = S.cur, list = d.docs.filter(function (x) { return x.type === 'report'; });
    body.innerHTML = '<div class="doc-new"><button id="mkRep"><span class="ic">📝</span><span><b>Create report</b><small>بيروح إشعار لقسم التقارير يملاه</small></span></button></div>' +
      '<div class="sbanner lock">🔒 التقارير دي داخلية للمركز بس، الجهات مش بتشوفها. بتتملى من قسم التقارير، وبعد الحفظ بتظهر هنا للعرض والطباعة.</div>' +
      (list.length ? '<div class="doc-list">' + list.map(function (x) {
        var done = (x.data || {}).status === 'done', open = done || isAdmin();
        return '<div class="doc-row' + (open ? '' : ' dim') + '" data-id="' + esc(x.id) + '" data-done="' + (done ? 1 : '') + '"' + (open ? '' : ' style="cursor:default"') + '><span class="ic">📝</span><div style="flex:1;min-width:180px"><div class="nm">Report <span class="ltr muted small">' + esc(x.number) + '</span> ' +
          (done ? '<span class="spill sp-approved">✓ اتملى</span>' : '<span class="spill sp-pending">⏳ بانتظار قسم التقارير</span>') + '</div>' +
          '<div class="muted small">' + esc(docSummary(x)) + '</div></div><div class="muted small">' + esc(fmtDT(x.at)) + (x.by ? ' · ' + esc(x.by) : '') + '</div>' +
          (isAdmin() ? '<button class="btn sm ghost rdel" title="امسح الـ Report" data-id="' + esc(x.id) + '">🗑</button>' : '') + '</div>';
      }).join('') + '</div>' : '<div class="empty">لسه مفيش Report للحالة دي</div>');
    $$('.rdel', body).forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); delReport(b.dataset.id, d.case.name, function () { drawTabs('report'); }); };
    });
    $('#mkRep', body).onclick = function () {
      openModal('Create report', '<p>هيتبعت طلب Report لحالة <b>' + esc(d.case.name) + '</b> لقسم التقارير، وهيوصلهم إشعار يملوه.</p>' +
        '<label class="f"><span>ملاحظة لقسم التقارير (اختياري)</span><input class="i" id="repNote" maxlength="300" placeholder="مثلاً: مطلوب للمدرسة"></label>', [
        { label: 'ابعت الطلب', cls: 'primary', onClick: function () {
          return api('requestReport', { caseId: d.case.id, note: ($('#repNote') || {}).value || '' }).then(function (r) {
            toast(r.notified ? 'اتبعت ✓ — قسم التقارير وصله إشعار' : 'اتعمل الطلب ✓ (مفيش مستخدم بدور «تقارير» لسه)');
            return api('getCase', { id: d.case.id }).then(function (nd) { S.cur = nd; S.caseCache[nd.case.id] = nd; drawTabs('report'); });
          });
        } },
        { label: 'إلغاء' }
      ]);
    };
    $$('.doc-row', body).forEach(function (r) {
      r.onclick = function () {
        if (r.dataset.done) location.hash = '#/case/' + d.case.id + '/doc/' + r.dataset.id;
        else if (isAdmin()) location.hash = '#/report/' + r.dataset.id;
      };
    });
  }

  function delReport(id, name, after) {
    openModal('مسح الـ Report', '<p>هيتمسح الـ Report بتاع <b>' + esc(name || '') + '</b>. ' + TRASH_NOTE() + ' متأكد؟</p>', [
      { label: 'أيوه امسح', cls: 'primary', onClick: function () {
        return api('deleteDoc', { id: id }).then(function () {
          if (S.cur) S.cur.docs = S.cur.docs.filter(function (x) { return x.id !== id; });
          toast('اتمسح'); after();
        });
      } },
      { label: 'لأ' }
    ]);
  }

  /* ---------- Reports tab (role «تقارير» + admins) ---------- */
  function viewReportsList() {
    var main = shell('reports');
    main.innerHTML = '<div class="row"><h1>Reports</h1></div><p class="muted">الطلبات اللي الموظفين بعتوها من الحالات. افتح الطلب واملاه واحفظه، وبعدها بيظهر للموظفين للعرض بس.</p>' +
      '<input class="i" id="rq" placeholder="بحث باسم العميل أو رقم الملف"><div id="rl" style="margin-top:12px"><div class="spinner"></div></div>';
    api('listReports').then(function (list) {
      function draw() {
        var q = ($('#rq').value || '').trim().toLowerCase();
        var rows = list.filter(function (x) { return !q || (x.clientName + ' ' + x.fileNo + ' ' + x.number).toLowerCase().indexOf(q) >= 0; });
        $('#rl').innerHTML = !list.length ? '<div class="empty">لسه مفيش طلبات Report</div>' : !rows.length ? '<div class="empty">مفيش نتايج</div>' :
          '<div class="spec-list">' + rows.map(function (x) {
            return '<div class="card spec-row" data-id="' + esc(x.id) + '"><span class="sic">📝</span><div class="t"><b>' + esc(x.clientName) + '</b> <span class="ltr muted small">' + esc(x.number) + '</span> ' +
              (x.status === 'done' ? '<span class="spill sp-approved">✓ اتملى</span>' : '<span class="spill sp-pending">⏳ مطلوب</span>') +
              '<div class="muted small">طلبه: ' + esc(x.by || '—') + ' · <span class="ltr">' + esc(fmtDT(x.at)) + '</span>' + (x.filledBy ? ' · ملاه: ' + esc(x.filledBy) : '') + '</div></div>' +
              '<button class="btn sm ghost rdel" title="امسح الـ Report" data-id="' + esc(x.id) + '">🗑</button></div>';
          }).join('') + '</div>';
        $$('#rl .spec-row').forEach(function (el) { el.onclick = function () { location.hash = '#/report/' + el.dataset.id; }; });
        $$('#rl .rdel').forEach(function (b) {
          b.onclick = function (e) {
            e.stopPropagation();
            var x = list.filter(function (y) { return y.id === b.dataset.id; })[0];
            delReport(x.id, x.clientName, function () { list = list.filter(function (y) { return y.id !== x.id; }); draw(); });
          };
        });
      }
      $('#rq').oninput = draw; draw();
    }).catch(function (e) { $('#rl').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  function viewReportEdit(id) {
    var main = shell('reports');
    main.innerHTML = '<div class="spinner"></div>';
    api('getReport', { id: id }).then(function (rp) {
      var st = { type: 'report', id: rp.id, number: rp.number, data: rp.data };
      if (!st.data.sections) st.data.sections = {};
      F.REPORT_SECTIONS.forEach(function (x) { var a = st.data.sections[x[0]]; if (!a || !a.length) st.data.sections[x[0]] = ['']; });
      var done = rp.status === 'done', form = F.FORMS.report;
      main.innerHTML =
        '<div class="case-head"><button class="back" id="bk" title="رجوع">→</button><div class="t"><h1>Report · ' + esc(rp.clientName) + ' <span class="ltr muted" style="font-size:16px">' + esc(rp.number) + '</span></h1>' +
        '<div class="fno">ملف <span class="ltr">' + esc(rp.fileNo) + '</span> · طلبه: ' + esc(rp.by || '—') + (rp.filledBy ? ' · ملاه: ' + esc(rp.filledBy) : '') + '</div></div>' +
        '<div class="actions-bar"><button class="btn" id="sv">حفظ</button><button class="btn primary" id="svp">حفظ وطباعة</button>' +
        (done ? '<button class="btn" id="pdf">تحميل PDF</button>' : '') + '<button class="btn danger" id="rdel">🗑 مسح الـ Report</button></div></div>' +
        (st.data.note ? '<div class="sbanner edit">📌 ملاحظة الطلب: ' + esc(st.data.note) + '</div>' : '') +
        (done ? '' : '<div class="sbanner edit">⏳ الطلب مستنيك تملاه. بعد «حفظ» الموظفين هيشوفوه للعرض بس.</div>') +
        '<div class="editor"><div class="card panel" id="fp"></div><div class="preview"><div class="preview-box" id="pv"></div></div></div>';
      $('#bk').onclick = function () { location.hash = '#/reports'; };
      $('#rdel').onclick = function () { delReport(rp.id, rp.clientName, function () { location.hash = '#/reports'; }); };
      setTimeout(function () { ensurePdfLibs().catch(function () { /* retried on use */ }); }, 800);
      var panel = $('#fp');
      function build() { panel.innerHTML = ''; panel.appendChild(buildInputs(st, false)); }
      function vals() { var v = clone(st.data); v.number = st.number; return v; }
      var t;
      function preview() {
        var pv = $('#pv'); if (!pv) return;
        var w = Math.min(pv.clientWidth - 28, 760); pv.innerHTML = '';
        form.pages.forEach(function (p) { pv.appendChild(F.renderPage(p, vals(), w / p.w)); });
        setTimeout(function () {
          var bx = $('.freport', pv), note = $('#rptFit'); if (!bx || !note) return;
          var k = bx.dataset.fit;
          note.textContent = k === 'over' ? '⚠️ الكلام كتير على صفحة واحدة — جزء منه مش هيظهر. قلّل النقط أو اختصرها.' : k && Number(k) < 0.9 ? 'الخط اتصغّر شوية علشان كل النقط تيجي في صفحة واحدة.' : '';
          note.style.color = k === 'over' ? '#c0392b' : '';
        }, 250);
      }
      build(); preview();
      panel.addEventListener('input', function (e) { var k = e.target.dataset.k; if (!k) return; setPath(st.data, k, e.target.value); clearTimeout(t); t = setTimeout(preview, 80); });
      panel.addEventListener('click', function (e) {
        var b = e.target.closest('[data-addpt],[data-delpt]'); if (!b) return;
        var sec = st.data.sections;
        if (b.dataset.addpt) (sec[b.dataset.addpt] = sec[b.dataset.addpt] || []).push('');
        else { var p = b.dataset.delpt.split('.'); sec[p[0]].splice(Number(p[1]), 1); }
        build(); preview();
        if (b.dataset.addpt) { var all = $$('[data-k^="sections.' + b.dataset.addpt + '."]', panel); if (all.length) all[all.length - 1].focus(); }
      });
      var rz; window.onresize = function () { clearTimeout(rz); rz = setTimeout(preview, 150); };
      function save() {
        return api('fillReport', { id: st.id, data: st.data }).then(function (r) {
          st.data = r.data;
          makePdf('report', vals()).then(readB64).then(function (b64) { return api('attachDocPdf', { id: st.id, b64: b64 }); })
            .catch(function (e) { console.warn('PDF archive failed', e); });
          return vals();
        });
      }
      $('#sv').onclick = function () { var b = this; b.disabled = true; save().then(function () { toast('اتحفظ ✓ — الموظفين يقدروا يشوفوه دلوقتي'); viewReportEdit(id); }).catch(function (e) { toast(e.message, true); b.disabled = false; }); };
      $('#svp').onclick = function () { var b = this; b.disabled = true; save().then(function (v) { return printForm('report', v); }).then(function () { viewReportEdit(id); }).catch(function (e) { toast(e.message, true); b.disabled = false; }); };
      if ($('#pdf')) $('#pdf').onclick = function () {
        var b = this; b.disabled = true;
        makePdf('report', vals()).then(function (blob) {
          var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'Report ' + rp.number + ' - ' + rp.clientName + '.pdf';
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
        }).catch(function (e) { toast(e.message, true); }).then(function () { b.disabled = false; });
      };
    }).catch(function (e) { main.innerHTML = '<div class="empty">' + esc(e.message) + '<br><br><a href="#/reports">رجوع</a></div>'; });
  }

  /* ======================= document editor ======================= */

  function defaults(type, cd) {
    var c = cd.case;
    var lastW = cd.docs.filter(function (x) { return x.type === 'warranty'; })[0];
    if (type === 'delivery') {
      // The paper form has 4 boxes: above knee, below knee, upper limb, other. Levels without their own box
      // tick the nearest one and write the exact level on the line next to it.
      var pt = c.prosthesisType || '', upper = pt === 'طرف علوي' || pt === 'فوق الكوع' || pt === 'تحت الكوع' || pt === 'مفصل الكتف';
      var t = { above: pt === 'فوق الركبة', below: pt === 'تحت الركبة', upper: upper, other: pt === 'أخرى' || pt === 'مفصل الركبة' || pt === 'مفصل الحوض' || pt === 'مشط القدم' };
      var typeOther = ['فوق الكوع', 'تحت الكوع', 'مفصل الكتف', 'مفصل الركبة', 'مفصل الحوض', 'مشط القدم'].indexOf(pt) >= 0 ? 'بتر ' + pt : '';
      return {
        date: todayISO(), name: c.name, phone: c.phone, nationalId: c.nationalId, guardian: c.guardian, type: t, typeOther: typeOther,
        rows: COMPONENTS.map(function () { return { brand: '', serial: '' }; }),
        warranty: lastW ? F.periodText(lastW.data.months) : '', warrantyCardNo: lastW ? lastW.number : '',
        done: { fit: false, train: false, care: false, card: false }, followUp: '', specialist: S.user.role === 'org' ? '' : S.user.name
      };
    }
    if (type === 'warranty') {
      return { name: c.name, type: c.prosthesisType || '', serial: '', fittingDate: todayISO(), months: 12 };
    }
    if (type === 'report') {
      var sec = {};
      F.REPORT_SECTIONS.forEach(function (x) { sec[x[0]] = ['']; });
      return { date: todayISO(), name: c.name, sections: sec };
    }
    var rec = cd.docs.filter(function (x) { return x.type === 'receipt'; })[0];
    return {
      date: todayISO(), name: c.name, phone: c.phone, for: '', method: 'cash', total: rec ? rec.data.total : '', paid: '',
      lines: blankLines(), autoRemaining: true, remaining: '', receivedBy: S.user.name
    };
  }

  // what was paid on this case in receipts issued BEFORE this one
  function previousPaid(cd, docId) {
    var me = cd.docs.filter(function (x) { return x.id === docId; })[0];
    var sum = 0;
    cd.docs.forEach(function (x) {
      if (x.type !== 'receipt' || x.id === docId) return;
      if (me && String(x.at) > String(me.at)) return;
      sum += Number(x.data.paid) || 0;
    });
    return sum;
  }

  // Same rule as the server: documents carry the case's file number.
  function nextDocNumber(cd, type) {
    var base = cd.case.fileNo, used = {}, max = 0;
    cd.docs.forEach(function (d) {
      if (d.type !== type) return;
      used[d.number] = 1;
      if (d.number === base) max = Math.max(max, 1);
      var m = String(d.number).match(/-(\d+)$/);
      if (m && String(d.number).indexOf(base + '-') === 0) max = Math.max(max, Number(m[1]));
    });
    if (type !== 'receipt' && !used[base] && !max) return base;
    return base + '-' + (max + 1);
  }

  function compute(type, data, number, cd, docId) {
    var v = clone(data);
    v.number = number || '';
    if (type === 'warranty') {
      var parts = v.multi ? (v.serials || []).filter(function (x) { return String(x.serial || '').trim() || String(x.part || '').trim(); }) : [];
      v.serialList = parts.length > 1 ? parts : [];
      v.serialNote = parts.length > 1 ? parts.length + ' قطع — السيريالات موضحة تحت' : '';
      v.serialOut = parts.length > 1 ? '' : parts.length ? parts[0].serial : v.serial;
      v.periodText = F.periodText(v.months);
      v.validUntil = F.addMonths(v.fittingDate, v.months);
    }
    if (type === 'receipt') {
      // amounts can be in several currencies: each line = amount × rate → EGP; "paid" is their sum
      if (v.lines) {
        var sum = 0, any = false;
        v.lines.forEach(function (l) {
          var a = Number(l.amount), egp = !l.currency || l.currency === 'EGP', r = egp ? 1 : Number(l.rate);
          l.amountText = l.amount !== '' && !isNaN(a) ? F.fmtMoney(a) : '';
          l.rateText = !egp && l.rate !== '' && !isNaN(r) ? String(l.rate) : '';
          l.eq = l.amount !== '' && !isNaN(a) && r > 0 ? Math.round(a * r * 100) / 100 : '';
          l.eqText = l.eq === '' ? '' : F.fmtMoney(l.eq);
          l.curText = l.eq !== '' ? (l.currency || 'EGP') : '';
          if (l.eq !== '') { sum += l.eq; any = true; }
        });
        v.paid = any ? String(Math.round(sum * 100) / 100) : '';
      }
      if (v.autoRemaining !== false) {
        var t = Number(v.total), p = Number(v.paid) || 0;
        v.remaining = v.total === '' || isNaN(t) ? '' : String(Math.max(0, t - previousPaid(cd, docId) - p));
      }
      v.words = F.amountInWords(v.paid);
    }
    return v;
  }

  function viewDoc(caseId, newType, docId) {
    var main = shell('cases');
    main.innerHTML = '<div class="spinner"></div>';
    var pCase = S.cur && S.cur.case.id === caseId ? Promise.resolve(S.cur) : S.caseCache[caseId] ? Promise.resolve(S.caseCache[caseId]) : api('getCase', { id: caseId });
    Promise.all([pCase, docId ? api('getDoc', { id: docId }) : Promise.resolve(null)]).then(function (r) {
      S.cur = r[0];
      var doc = r[1];
      if (newType && !can('edit')) { location.hash = '#/case/' + caseId + '/docs'; return; }
      if (newType === 'report' || (doc && doc.type === 'report' && !isStaff())) { location.hash = '#/case/' + caseId + '/report'; return; }
      var type = doc ? doc.type : newType;
      if (!F.FORMS[type]) { location.hash = '#/case/' + caseId + '/docs'; return; }
      if (type === 'spec') { if (doc) drawSpecDoc(doc); else location.hash = '#/case/' + caseId + '/docs'; return; }
      var data = doc ? doc.data : defaults(type, S.cur);
      if (type === 'receipt' && !data.lines) { data.lines = blankLines(); if (data.paid !== '' && data.paid != null) data.lines[0].amount = String(data.paid); }
      drawEditor({ caseId: caseId, type: type, id: doc ? doc.id : null, number: doc ? doc.number : '', data: data,
        orgVisible: doc ? doc.orgVisible !== false : true });
    }).catch(function (e) { main.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  // A specification put into the case from the specification tab: view, print, PDF (edits happen on the specification)
  function drawSpecDoc(doc) {
    var cd = S.cur, main = $('#main'), vals = doc.data;
    main.innerHTML =
      '<div class="case-head"><button class="back" id="bk" title="رجوع">→</button>' +
      '<div class="t"><h1>توصيف الطرف <span class="ltr muted" style="font-size:16px">' + esc(doc.number || '') + '</span></h1>' +
      '<div class="fno">' + esc(cd.case.name) + ' · <span class="ltr">' + esc(cd.case.fileNo) + '</span></div></div>' +
      '<div class="actions-bar">' + (isAdmin() && vals.specId ? '<a class="btn" href="#/spec/' + esc(vals.specId) + '">📐 افتح التوصيف</a>' : '') +
      '<button class="btn primary" id="pr">طباعة</button><button class="btn" id="pdf">تحميل PDF</button>' +
      (can('del') ? '<button class="btn danger" id="dd">مسح</button>' : '') + '</div></div>' +
      '<div class="sbanner lock">📐 نسخة من التوصيف اتحطت في الحالة. التعديل بيبقى من تاب التوصيف، وبعدها «ضيفه لحالة» تاني يحدّث النسخة دي.</div>' +
      '<div class="preview-box" id="pv" style="max-width:820px;margin:0 auto"></div>';
    function draw() { var pv = $('#pv'); if (!pv) return; pv.innerHTML = ''; var w = Math.min(pv.clientWidth - 28, 760); F.FORMS.spec.pages.forEach(function (p) { pv.appendChild(F.renderPage(p, vals, w / p.w)); }); }
    draw(); window.onresize = draw;
    $('#bk').onclick = function () { location.hash = '#/case/' + cd.case.id + '/docs'; };
    $('#pr').onclick = function () { printForm('spec', vals); };
    $('#pdf').onclick = function () {
      var b = this; b.disabled = true; toast('بيتجهز…');
      makePdf('spec', vals).then(function (blob) {
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'توصيف الطرف - ' + cd.case.name + ' ' + (doc.number || '') + '.pdf';
        document.body.appendChild(a); a.click(); a.remove(); b.disabled = false;
      }).catch(function (e) { toast(e.message, true); b.disabled = false; });
    };
    if ($('#dd')) $('#dd').onclick = function () {
      openModal('مسح التوصيف من الحالة', '<p>هتتمسح نسخة التوصيف من نماذج الحالة بس، والتوصيف نفسه هيفضل في تاب التوصيف. ' + TRASH_NOTE() + '</p>', [
        { label: 'امسح', cls: 'primary', onClick: function () { return api('deleteDoc', { id: doc.id }).then(function () { S.cur = null; toast('اتمسح'); location.hash = '#/case/' + cd.case.id + '/docs'; }); } },
        { label: 'إلغاء' }
      ]);
    };
  }

  function drawEditor(st) {
    // A saved form opens locked; staff press «✎ تعديل» to change it (e.g. fix a wrong amount on a receipt)
    var cd = S.cur, form = F.FORMS[st.type], canEdit = can('edit') && st.type !== 'report', locked = !!st.id && !st.editing, ro = !canEdit || locked;
    var main = $('#main');
    main.innerHTML =
      '<div class="case-head"><button class="back" id="bk" title="رجوع">→</button>' +
      '<div class="t"><h1>' + esc(form.title) + ' <span class="ltr muted" style="font-size:16px" id="dn">' + esc(st.number || '') + '</span></h1>' +
      '<div class="fno">' + esc(cd.case.name) + ' · <span class="ltr">' + esc(cd.case.fileNo) + '</span>' +
      (isStaff() && cd.case.orgId && st.id && st.type !== 'report' ? ' ' + visChip(st.orgVisible !== false) : '') + '</div></div>' +
      '<div class="actions-bar">' +
      (canEdit && locked ? '<button class="btn primary" id="ed">✎ تعديل</button>' : '') +
      (ro ? '' : '<button class="btn" id="sv">حفظ</button><button class="btn primary" id="svp">حفظ وطباعة</button>') +
      (st.id && !ro ? '<button class="btn" id="cx">إلغاء التعديل</button>' : '') +
      (st.id ? (ro ? '<button class="btn' + (canEdit ? '' : ' primary') + '" id="pr">طباعة</button>' : '') + '<button class="btn" id="pdf">تحميل PDF</button>' : '') +
      (st.id && canEdit ? '<button class="btn wa" id="wa">' + WA_ICON + ' واتساب</button>' : '') +
      (st.type === 'report' && isAdmin() ? '<a class="btn" href="#/report/' + esc(st.id) + '">✎ عدّل في Reports</a>' : '') +
      (st.id && can('del') && (st.type !== 'report' || isAdmin()) ? '<button class="btn danger" id="dd">مسح</button>' : '') +
      '</div></div>' +
      (st.type === 'report' ? '<div class="sbanner lock">🔒 الـ Report للعرض والطباعة بس. بيتعدل من قسم التقارير.</div>' : '') +
      (st.id && canEdit ? '<div class="sbanner ' + (locked ? 'lock' : 'edit') + '">' + (locked ? '🔒 النموذج محفوظ. علشان تغيّر فيه دوس «✎ تعديل».' : '✎ إنت بتعدّل النموذج دلوقتي. التغييرات مش بتتحفظ غير لما تدوس «حفظ».') + '</div>' : '') +
      '<div class="editor"><div class="card panel" id="fp"></div><div class="preview"><div class="preview-box" id="pv"></div>' +
      (st.id ? '' : '<p class="muted small" style="text-align:center">' + (st.type === 'receipt' ? 'رقم الإيصال' : st.type === 'warranty' ? 'رقم الكارت' : 'رقم الملف') + ' بيظهر بعد الحفظ</p>') + '</div></div>';

    var backTab = st.type === 'report' ? '/report' : '/docs';
    $('#bk').onclick = function () { location.hash = '#/case/' + st.caseId + backTab; };
    setTimeout(function () { ensurePdfLibs().catch(function () { /* retried on use */ }); }, 800);
    var panel = $('#fp');
    panel.appendChild(buildInputs(st, ro));

    function values() { return compute(st.type, st.data, st.number || nextDocNumber(cd, st.type), cd, st.id); }
    function refresh() {
      var v = values();
      var pe = $('[data-k=paidEdit]', panel);
      if (pe) { var multi = paidLine(st.data.lines || []) < 0; pe.readOnly = multi; pe.title = multi ? 'المدفوع ده مجموع أكتر من مبلغ أو عملة، عدّل المبالغ في الجدول فوق' : ''; }
      $$('[data-out]', panel).forEach(function (o) {
        var k = o.dataset.out, val = k.indexOf('.') >= 0 ? getPath(v, k) : v[k];
        if (o.dataset.fmt === 'date') val = F.fmtDate(val);
        if (o.dataset.fmt === 'money') val = F.fmtMoney(val);
        if (o.tagName === 'INPUT') { if (document.activeElement !== o) o.value = val == null ? '' : val; } else o.textContent = val || '—';
      });
      drawPreview(v);
    }
    var pvTimer;
    function drawPreview(v) {
      var pv = $('#pv'); if (!pv) return;
      var w = Math.min(pv.clientWidth - 28, 760);
      pv.innerHTML = '';
      form.pages.forEach(function (p) { pv.appendChild(F.renderPage(p, v, w / p.w)); });
      if (st.type === 'report') setTimeout(function () {
        var bx = $('.freport', pv), note = $('#rptFit'); if (!bx || !note) return;
        var k = bx.dataset.fit;
        note.textContent = k === 'over' ? '⚠️ الكلام كتير على صفحة واحدة — جزء منه مش هيظهر. قلّل النقط أو اختصرها.' : k && Number(k) < 0.9 ? 'الخط اتصغّر شوية علشان كل النقط تيجي في صفحة واحدة.' : '';
        note.style.color = k === 'over' ? '#c0392b' : '';
      }, 250);
    }
    panel.addEventListener('input', function (e) {
      var t = e.target, k = t.dataset.k; if (!k) return;
      var val = t.type === 'checkbox' ? t.checked : t.type === 'radio' ? t.value : t.value;
      if (t.type === 'radio' && !t.checked) return;
      if (k === 'paidEdit') { // typing the paid amount writes it into the (single, EGP) amount line
        var L = st.data.lines || (st.data.lines = blankLines()), ix = paidLine(L);
        if (ix < 0) return;
        L[ix].amount = val; L[ix].currency = 'EGP'; L[ix].rate = '';
        var li = $('[data-k="lines.' + ix + '.amount"]', panel); if (li) li.value = val;
        var lc = $('[data-k="lines.' + ix + '.currency"]', panel); if (lc) lc.value = 'EGP';
        clearTimeout(pvTimer); pvTimer = setTimeout(refresh, 60);
        return;
      }
      setPath(st.data, k, val);
      if (k === 'remaining') { st.data.autoRemaining = false; var ar = $('[data-k=autoRemaining]', panel); if (ar) ar.checked = false; }
      if (k === 'autoRemaining' && val) { /* recalculated in compute */ }
      clearTimeout(pvTimer); pvTimer = setTimeout(refresh, 60);
    });
    panel.addEventListener('change', function (e) { if (e.target.type === 'radio' || e.target.type === 'checkbox') refresh(); });
    panel.addEventListener('click', function (e) { // Report: «+ نقطة» / 🗑 per section
      var b = e.target.closest('[data-addpt],[data-delpt]'); if (!b || ro) return;
      var sec = st.data.sections || (st.data.sections = {});
      if (b.dataset.addpt) { (sec[b.dataset.addpt] = sec[b.dataset.addpt] || []).push(''); }
      else { var p = b.dataset.delpt.split('.'); (sec[p[0]] || []).splice(Number(p[1]), 1); }
      panel.innerHTML = ''; panel.appendChild(buildInputs(st, ro)); refresh();
      if (b.dataset.addpt) { var all = $$('[data-k^="sections.' + b.dataset.addpt + '."]', panel); if (all.length) all[all.length - 1].focus(); }
    });
    var rz; window.onresize = function () { clearTimeout(rz); rz = setTimeout(function () { if ($('#pv')) drawPreview(values()); }, 150); };
    refresh();

    function save() {
      return askVisibility(st, cd.case).then(function (vis) {
        if (vis === null) { var c = new Error('cancel'); c.code = 'cancel'; throw c; }
        st.orgVisible = vis;
        return saveNow();
      });
    }
    function saveNow() {
      var full = values();
      delete full.number;
      var payload = { id: st.id, caseId: st.caseId, type: st.type, data: full, orgVisible: st.orgVisible };
      return api('saveDoc', payload).then(function (doc) {
        var wasNew = !st.id;
        st.id = doc.id; st.number = doc.number; st.data = doc.data;
        var i = -1;
        cd.docs.forEach(function (x, j) { if (x.id === doc.id) i = j; });
        st.orgVisible = doc.orgVisible !== false;
        var row = { id: doc.id, type: doc.type, number: doc.number, data: doc.data, pdfFileId: doc.pdfFileId, by: S.user.name, at: doc.at, updatedAt: doc.updatedAt, orgVisible: doc.orgVisible };
        if (i >= 0) cd.docs[i] = Object.assign(cd.docs[i], row); else cd.docs.unshift(row);
        S.cases = null;
        if (wasNew) history.replaceState(null, '', '#/case/' + st.caseId + '/doc/' + doc.id);
        var v = values();
        // keep a PDF copy inside the case folder on Drive (in the background)
        makePdf(st.type, v).then(function (pdf) { return readB64(pdf); })
          .then(function (b64) { return api('attachDocPdf', { id: doc.id, b64: b64 }); })
          .catch(function (e) { console.warn('PDF archive failed', e); });
        return v;
      });
    }
    function afterSave() { st.editing = false; drawEditor(st); }
    if ($('#ed')) $('#ed').onclick = function () { st.backup = JSON.parse(JSON.stringify(st.data)); st.editing = true; drawEditor(st); };
    if ($('#cx')) $('#cx').onclick = function () { if (st.backup) st.data = st.backup; st.backup = null; st.editing = false; drawEditor(st); };

    if (!ro) {
      $('#sv').onclick = function () {
        var b = this; b.disabled = true;
        save().then(function () { toast('اتحفظ ✓ ونسخة PDF بتتحفظ في فولدر الحالة'); afterSave(); }).catch(function (e) { if (e.code !== 'cancel') toast(e.message, true); b.disabled = false; });
      };
      $('#svp').onclick = function () {
        var b = this; b.disabled = true;
        save().then(function (v) { afterSave(); return printForm(st.type, v); }).catch(function (e) { if (e.code !== 'cancel') toast(e.message, true); b.disabled = false; });
      };
    }
    if ($('#pr')) $('#pr').onclick = function () { printForm(st.type, values()); };
    if ($('#pdf')) $('#pdf').onclick = function () {
      var b = this; b.disabled = true; var old = b.textContent; b.textContent = 'بيتجهز…';
      makePdf(st.type, values()).then(function (blob) {
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = form.title + ' ' + (st.number || '') + ' - ' + cd.case.name + '.pdf';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
      }).catch(function (e) { toast(e.message, true); }).then(function () { b.disabled = false; b.textContent = old; });
    };
    if ($('#wa')) $('#wa').onclick = function () { whatsappModal(st, values()); };
    if ($('#dd')) $('#dd').onclick = function () {
      if (!confirmInline(this, 'دوس تاني للتأكيد')) return;
      api('deleteDoc', { id: st.id }).then(function () {
        cd.docs = cd.docs.filter(function (x) { return x.id !== st.id; }); toast('اتمسح'); location.hash = '#/case/' + st.caseId + backTab;
      }).catch(function (e) { toast(e.message, true); });
    };
  }

  /* ---------- who can see a document ---------- */

  function visChip(on) {
    return on ? '<span class="chip vis-on">👁 ظاهر للجهة</span>' : '<span class="chip vis-off">🔒 مخفي عن الجهة</span>';
  }

  // Asked on every save. Cases with no organization skip the question.
  function askVisibility(st, c) {
    if (st.type === 'report') return Promise.resolve(false); // reports never go to organizations
    if (!c.orgId) return Promise.resolve(true);
    var org = orgName(c.orgId) || 'الجهة';
    return new Promise(function (resolve) {
      closeModal();
      var bg = h('<div class="modal-bg"><div class="modal vis-modal"><h2>النموذج ده يظهر للجهة؟</h2>' +
        '<p class="muted" style="margin:0">' + esc(org) + ' هتشوف النموذج ده في ملف الحالة وتقدر تطبعه وتحمّله، ولا يفضل جوه المركز بس؟</p>' +
        '<div class="vis-choices">' +
        '<button class="vis-choice' + (st.orgVisible !== false ? ' cur' : '') + '" data-v="1"><span class="ic">👁</span><b>يظهر للجهة</b><small>' + esc(org) + ' تقدر تشوفه</small></button>' +
        '<button class="vis-choice' + (st.orgVisible === false ? ' cur' : '') + '" data-v="0"><span class="ic">🔒</span><b>ميظهرش للجهة</b><small>للمركز بس</small></button>' +
        '</div><div class="row"><span class="spacer"></span><button class="btn" data-v="x">إلغاء</button></div></div></div>');
      function done(v) { bg.remove(); document.removeEventListener('keydown', onKey); resolve(v); }
      function onKey(e) { if (e.key === 'Escape') done(null); }
      $$('[data-v]', bg).forEach(function (b) {
        b.onclick = function () { done(b.dataset.v === 'x' ? null : b.dataset.v === '1'); };
      });
      bg.addEventListener('mousedown', function (e) { if (e.target === bg) done(null); });
      document.addEventListener('keydown', onKey);
      document.body.appendChild(bg);
    });
  }

  /* ---------- WhatsApp ---------- */

  var WA_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.8-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2c0 1.3.9 2.5 1 2.7.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/></svg>';

  function waNumber(phone) {
    var d = String(phone || '').replace(/[^0-9]/g, '');
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (d.length === 11 && d.charAt(0) === '0') d = '2' + d;   // 01xxxxxxxxx -> 201xxxxxxxxx (Egypt)
    else if (d.length === 10 && d.charAt(0) === '1') d = '20' + d;
    return d.length >= 10 ? d : '';
  }

  function whatsappModal(st, values) {
    var c = S.cur.case, form = F.FORMS[st.type];
    var org = S.orgs.filter(function (o) { return o.id === c.orgId; })[0];
    var opts = [];
    if (org) opts.push(['org', 'الجهة: ' + org.name, org.phone || '']);
    opts.push(['client', 'العميل: ' + c.name, c.phone || '']);
    opts.push(['other', 'رقم تاني', '']);
    var first = opts.filter(function (o) { return waNumber(o[2]); })[0] || opts[opts.length - 1];
    var body = h('<div style="display:grid;gap:12px"><div class="muted small">' + esc(form.title) + ' <span class="ltr">' + esc(st.number) + '</span> · ' + esc(c.name) + '</div>' +
      '<div style="display:grid;gap:6px">' + opts.map(function (o) {
        var ok = o[0] === 'other' || waNumber(o[2]);
        return '<label class="chk"><input type="radio" name="to" value="' + o[0] + '"' + (o === first ? ' checked' : '') + (ok ? '' : ' disabled') + '>' + esc(o[1]) +
          (o[2] ? ' <span class="ltr muted small">' + esc(o[2]) + '</span>' : (o[0] === 'other' ? '' : ' <span class="muted small">(مفيش رقم متسجل)</span>')) + '</label>';
      }).join('') + '</div>' +
      '<input class="i ltr" id="waOther" placeholder="01xxxxxxxxx" inputmode="tel" style="display:none">' +
      '<div class="wa-how"><b>لينك</b>: الرسالة بتتبعت جاهزة ومعاها لينك الـ PDF، وأي حد معاه اللينك يقدر يفتحه.<br><b>ملف</b>: الـ PDF بيتحمّل عندك والمحادثة بتفتح، وإنت ترفقه بنفسك.</div></div>');
    function sync() { $('#waOther', body).style.display = $('[name=to]:checked', body).value === 'other' ? '' : 'none'; }
    $$('[name=to]', body).forEach(function (r) { r.onchange = sync; }); sync();
    function target() {
      var k = $('[name=to]:checked', body).value;
      var n = k === 'other' ? waNumber($('#waOther', body).value) : waNumber((opts.filter(function (o) { return o[0] === k; })[0] || [])[2]);
      if (!n) throw new Error('اكتب رقم واتساب صحيح');
      return n;
    }
    function text(url) {
      return 'مركز قدرة للأطراف الصناعية\n' + form.title + ' ' + (st.number || '') + '\nالعميل: ' + c.name + (url ? '\n' + url : '');
    }
    function go(withLink) {
      var n = target();
      var w = window.open('', '_blank'); // opened now so the browser doesn't block it
      return makePdf(st.type, values).then(function (blob) {
        if (!withLink) {
          var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
          a.download = form.title + ' ' + (st.number || '') + ' - ' + c.name + '.pdf';
          document.body.appendChild(a); a.click(); a.remove();
          return null;
        }
        return readB64(blob).then(function (b64) { return api('attachDocPdf', { id: st.id, b64: b64, share: true }); }).then(function (r) { return r.url; });
      }).then(function (url) {
        var link = 'https://wa.me/' + n + '?text=' + encodeURIComponent(text(url));
        if (w) w.location.href = link; else location.href = link;
        if (!withLink) toast('الملف اتحمّل، ارفقه في المحادثة');
      }).catch(function (e) { if (w) w.close(); throw e; });
    }
    openModal('ابعت على واتساب', body, [
      { label: 'ابعت لينك', cls: 'primary', onClick: function () { return go(true); } },
      { label: 'ابعت الملف', onClick: function () { return go(false); } },
      { label: 'إلغاء' }
    ]);
  }

  function inp(label, k, val, opts) {
    opts = opts || {};
    return '<label class="f"><span>' + label + '</span><input class="i' + (opts.ltr ? ' ltr' : '') + '" data-k="' + k + '" type="' + (opts.type || 'text') + '"' +
      (opts.mode ? ' inputmode="' + opts.mode + '"' : '') + ' value="' + esc(val == null ? '' : val) + '"' + (opts.ro ? ' readonly' : '') + '></label>';
  }
  function cbx(label, k, on, ro) {
    return '<label class="chk"><input type="checkbox" data-k="' + k + '"' + (on ? ' checked' : '') + (ro ? ' disabled' : '') + '>' + label + '</label>';
  }
  // Which money line "paid" can be typed into: the only filled line if it's in EGP (or the first line if all are empty); -1 if several lines/currencies
  function paidLine(L) {
    var filled = [];
    L.forEach(function (l, i) { if (l && l.amount !== '' && l.amount != null) filled.push(i); });
    if (!filled.length) return L.length ? 0 : -1;
    if (filled.length > 1) return -1;
    var l = L[filled[0]];
    return !l.currency || l.currency === 'EGP' ? filled[0] : -1;
  }

  function out(label, k, fmt) {
    return '<label class="f"><span>' + label + '</span><input class="i" data-out="' + k + '"' + (fmt ? ' data-fmt="' + fmt + '"' : '') + ' readonly tabindex="-1"></label>';
  }

  function buildInputs(st, ro) {
    var d = st.data, html = '';
    if (st.type === 'report') {
      html += '<fieldset><legend>بيانات التقرير</legend><div class="grid2">' + inp('التاريخ', 'date', d.date, { type: 'date', ro: ro }) +
        inp('اسم العميل (بعد «الأستاذ/»)', 'name', d.name, { ro: ro }) + '</div></fieldset>';
      F.REPORT_SECTIONS.forEach(function (x) {
        var pts = (d.sections || {})[x[0]] || [];
        html += '<fieldset class="rpt-sec"><legend>' + esc(x[1].replace(/:$/, '')) + ' <span class="muted small">(' + pts.length + ' نقطة)</span></legend>' +
          pts.map(function (t, i) {
            return '<div class="rpt-pt"><span class="dot">●</span><textarea class="i" rows="1" data-k="sections.' + x[0] + '.' + i + '"' + (ro ? ' readonly placeholder="—"' : ' placeholder="اكتب النقطة…"') + '>' + esc(t) + '</textarea>' +
              (ro ? '' : '<button type="button" class="btn sm ghost" data-delpt="' + x[0] + '.' + i + '" title="امسح النقطة">🗑</button>') + '</div>';
          }).join('') +
          (ro ? '' : '<button type="button" class="btn sm" data-addpt="' + x[0] + '">+ نقطة</button>') + '</fieldset>';
      });
      html += '<p class="muted small" id="rptFit"></p>';
      var rw = h('<div style="display:grid;gap:14px">' + html + '</div>');
      $$('textarea', rw).forEach(function (t) { function g() { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; } t.addEventListener('input', g); setTimeout(g, 0); });
      return rw;
    }
    if (st.type === 'delivery') {
      html +=
        '<fieldset><legend>بيانات العميل</legend>' + inp('تاريخ الاستلام', 'date', d.date, { type: 'date', ro: ro }) +
        '<div class="grid2">' + inp('اسم العميل', 'name', d.name, { ro: ro }) + inp('رقم التليفون', 'phone', d.phone, { ltr: 1, mode: 'tel', ro: ro }) + '</div>' +
        '<div class="grid2">' + inp('الرقم القومي', 'nationalId', d.nationalId, { ltr: 1, mode: 'numeric', ro: ro }) + inp('ولي الأمر (لو موجود)', 'guardian', d.guardian, { ro: ro }) + '</div></fieldset>' +
        '<fieldset><legend>نوع الطرف</legend><div class="row">' + cbx('فوق الركبة', 'type.above', d.type.above, ro) + cbx('تحت الركبة', 'type.below', d.type.below, ro) +
        cbx('طرف علوي', 'type.upper', d.type.upper, ro) + cbx('أخرى', 'type.other', d.type.other, ro) + '</div>' +
        inp('لو أخرى، اكتب النوع', 'typeOther', d.typeOther, { ro: ro }) + '</fieldset>' +
        '<fieldset><legend>المكونات</legend><div class="comp-table"><span class="h">المكوّن</span><span class="h">الماركة / الموديل</span><span class="h">الرقم المسلسل / الكود</span>' +
        COMPONENTS.map(function (n, i) {
          return '<span>' + n + '</span><input class="i" data-k="rows.' + i + '.brand" value="' + esc(d.rows[i].brand) + '"' + (ro ? ' readonly' : '') + '>' +
            '<input class="i ltr" data-k="rows.' + i + '.serial" value="' + esc(d.rows[i].serial) + '"' + (ro ? ' readonly' : '') + '>';
        }).join('') + '</div></fieldset>' +
        '<fieldset><legend>الضمان</legend><div class="grid2">' + inp('مدة الضمان', 'warranty', d.warranty, { ro: ro }) + inp('رقم كارت الضمان', 'warrantyCardNo', d.warrantyCardNo, { ltr: 1, ro: ro }) + '</div></fieldset>' +
        '<fieldset><legend>تم مع العميل</legend>' + cbx('تجربة الطرف والتأكد من المقاس والضبط', 'done.fit', d.done.fit, ro) + cbx('تدريب العميل على اللبس والخلع والمشي', 'done.train', d.done.train, ro) +
        cbx('شرح طريقة النضافة والعناية بالطرف', 'done.care', d.done.care, ro) + cbx('تسليم كارت الضمان وشرح شروطه', 'done.card', d.done.card, ro) + '</fieldset>' +
        '<div class="grid2">' + inp('ميعاد أول متابعة', 'followUp', d.followUp, { type: 'date', ro: ro }) + inp('الأخصائي المسؤول', 'specialist', d.specialist, { ro: ro }) + '</div>';
    } else if (st.type === 'warranty') {
      html +=
        inp('اسم العميل', 'name', d.name, { ro: ro }) +
        '<div class="grid2">' + inp('نوع الطرف', 'type', d.type, { ro: ro }) + '<div id="wsn1"' + (d.multi ? ' hidden' : '') + '>' + inp('رقم الطرف / الكود', 'serial', d.serial, { ltr: 1, ro: ro }) + '</div></div>' +
        '<fieldset class="wser"><legend>السيريالات</legend>' + cbx('أكتر من قطعة / أكتر من سيريال', 'multi', d.multi, ro) + '<div id="wsl"></div></fieldset>' +
        '<div class="grid2">' + inp('تاريخ التركيب', 'fittingDate', d.fittingDate, { type: 'date', ro: ro }) +
        '<label class="f"><span>مدة الضمان</span><select class="i" data-k="months"' + (ro ? ' disabled' : '') + '>' + [3, 6, 12, 18, 24, 36].map(function (m) {
          return '<option value="' + m + '"' + (Number(d.months) === m ? ' selected' : '') + '>' + F.periodText(m) + '</option>';
        }).join('') + '</select></label></div>' +
        '<div class="grid2">' + out('ينتهي الضمان في', 'validUntil', 'date') + out('رقم الكارت', 'number') + '</div>';
    } else {
      html +=
        '<div class="grid2">' + inp('التاريخ', 'date', d.date, { type: 'date', ro: ro }) + out('رقم الإيصال', 'number') + '</div>' +
        '<div class="grid2">' + inp('اسم العميل', 'name', d.name, { ro: ro }) + inp('رقم التليفون', 'phone', d.phone, { ltr: 1, mode: 'tel', ro: ro }) + '</div>' +
        inp('وذلك مقابل', 'for', d.for, { ro: ro }) +
        '<fieldset><legend>طريقة الدفع</legend><div class="row">' + METHODS.map(function (m) {
          return '<label class="chk"><input type="radio" name="pm" data-k="method" value="' + m[0] + '"' + (d.method === m[0] ? ' checked' : '') + (ro ? ' disabled' : '') + '>' + m[1] + '</label>';
        }).join('') + '</div></fieldset>' +
        '<fieldset><legend>المبالغ المدفوعة</legend><div class="money-table"><span class="h">المبلغ</span><span class="h">العملة</span><span class="h">سعر الصرف</span><span class="h">بالجنيه</span>' +
        d.lines.map(function (l, i) {
          return '<input class="i ltr" type="number" inputmode="decimal" data-k="lines.' + i + '.amount" value="' + esc(l.amount) + '"' + (ro ? ' readonly' : '') + '>' +
            '<select class="i ltr" data-k="lines.' + i + '.currency"' + (ro ? ' disabled' : '') + '>' + CURRENCIES.map(function (c) {
              return '<option value="' + c + '"' + ((l.currency || 'EGP') === c ? ' selected' : '') + '>' + c + '</option>';
            }).join('') + '</select>' +
            '<input class="i ltr rate" type="number" inputmode="decimal" data-k="lines.' + i + '.rate" placeholder="—" value="' + esc(l.rate) + '"' + (ro ? ' readonly' : '') + '>' +
            '<input class="i ltr" data-out="lines.' + i + '.eqText" readonly tabindex="-1">';
        }).join('') + '</div><div class="muted small">لو الدفع بعملة غير الجنيه، اختار العملة واكتب سعر الصرف، والمعادل بالجنيه بيتحسب لوحده.</div></fieldset>' +
        '<div class="grid3">' + inp('الإجمالي', 'total', d.total, { type: 'number', mode: 'decimal', ro: ro }) + (ro ? out('المدفوع (بالجنيه)', 'paid', 'money') : '<label class="f"><span>المدفوع (بالجنيه)</span><input class="i ltr" type="number" inputmode="decimal" data-k="paidEdit" data-out="paid"></label>') +
        inp('المتبقي', 'remaining', d.remaining, { type: 'number', mode: 'decimal', ro: ro }) + '</div>' +
        (ro ? '' : '<div>' + cbx('احسب المتبقي أوتوماتيك', 'autoRemaining', d.autoRemaining !== false, ro) +
          '<div class="muted small">المدفوع قبل كده للحالة دي: ' + F.fmtMoney(previousPaid(S.cur, st.id)) + ' جنيه</div></div>') +
        out('المبلغ المدفوع بالحروف', 'words') +
        inp('اسم المستلم', 'receivedBy', d.receivedBy, { ro: ro });
    }
    var wrap = h('<div style="display:grid;gap:14px">' + html + '</div>');
    if (st.type === 'warranty') warrantySerials(wrap, d, ro);
    if (st.type === 'receipt') {
      // when auto is on, keep the "remaining" box in sync
      var rem = $('[data-k=remaining]', wrap);
      rem.setAttribute('data-out', 'remaining');
    }
    return wrap;
  }

  // Warranty card: one serial, or a list of parts each with its own serial
  function warrantySerials(wrap, d, ro) {
    var box = $('#wsl', wrap), one = $('#wsn1', wrap), multi = $('[data-k=multi]', wrap);
    function poke() { multi.dispatchEvent(new Event('change', { bubbles: true })); } // redraws the preview
    function draw() {
      one.hidden = !!d.multi;
      if (!d.multi) { box.innerHTML = ''; return; }
      if (!d.serials || !d.serials.length) d.serials = [{ part: d.type || '', serial: d.serial || '' }, { part: '', serial: '' }];
      box.innerHTML = '<div class="ser-t"><span class="h">القطعة</span><span class="h">السيريال / الكود</span><span></span>' + d.serials.map(function (x, i) {
        return '<input class="i" data-k="serials.' + i + '.part" placeholder="مثلاً: القدم" value="' + esc(x.part) + '"' + (ro ? ' readonly' : '') + '>' +
          '<input class="i ltr" data-k="serials.' + i + '.serial" value="' + esc(x.serial) + '"' + (ro ? ' readonly' : '') + '>' +
          (ro || d.serials.length < 2 ? '<span></span>' : '<button type="button" class="btn sm ghost" data-rm="' + i + '" title="شيل">✕</button>');
      }).join('') + '</div>' +
        (ro || d.serials.length >= 9 ? '' : '<button type="button" class="btn sm" id="wadd">+ قطعة تانية</button>') +
        '<p class="muted small">السيريالات بتتطبع في المساحة الفاضية تحت رقم الكارت، وخانة «رقم الطرف» بيتكتب فيها عدد القطع.</p>';
      $$('[data-rm]', box).forEach(function (b) { b.onclick = function () { d.serials.splice(Number(b.dataset.rm), 1); draw(); poke(); }; });
      var add = $('#wadd', box); if (add) add.onclick = function () { d.serials.push({ part: '', serial: '' }); draw(); poke(); $$('[data-k$=".part"]', box).pop().focus(); };
    }
    multi.addEventListener('change', function (e) { if (e.isTrusted) draw(); });
    draw();
  }

  /* ======================= print & PDF ======================= */

  function pxPerPt(form, page) {
    var mmToPx = 96 / 25.4;
    return Math.min((form.paper.w - 0.4) * mmToPx / page.w, (form.paper.h - 0.4) * mmToPx / page.h);
  }

  function waitImages(root) {
    return Promise.all($$('img', root).map(function (img) {
      return img.complete ? Promise.resolve() : new Promise(function (r) { img.onload = img.onerror = r; });
    })).then(function () { return document.fonts && document.fonts.ready; });
  }

  function printForm(type, values) {
    var form = F.FORMS[type], root = $('#print-root');
    root.innerHTML = '';
    form.pages.forEach(function (p) { root.appendChild(F.renderPage(p, values, pxPerPt(form, p))); });
    F.fitAll(root);
    var style = $('#page-style') || document.head.appendChild(h('<style id="page-style"></style>'));
    style.textContent = '@page { size: ' + form.paper.w + 'mm ' + form.paper.h + 'mm; margin: 0; }';
    return waitImages(root).then(function () { window.print(); });
  }

  var pdfLibs = null;
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var sc = document.createElement('script'); sc.src = src; sc.onload = res;
      sc.onerror = function () { rej(new Error('مكتبة الـ PDF متحملتش، اتأكد من النت')); };
      document.head.appendChild(sc);
    });
  }
  function ensurePdfLibs() {
    if (window.html2canvas && window.jspdf) return Promise.resolve();
    if (!pdfLibs) pdfLibs = Promise.all([
      loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'),
      loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js')
    ]).catch(function (e) { pdfLibs = null; throw e; });
    return pdfLibs;
  }

  function makePdf(type, values) {
    return ensurePdfLibs().then(function () { return makePdfNow(type, values); });
  }

  function makePdfNow(type, values) {
    var form = F.FORMS[type];
    var holder = h('<div style="position:fixed;left:-30000px;top:0;direction:rtl"></div>');
    document.body.appendChild(holder);
    var pages = form.pages.map(function (p) { var el = F.renderPage(p, values, 2); holder.appendChild(el); return el; });
    F.fitAll(holder);
    var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: [form.paper.w, form.paper.h], orientation: form.paper.w > form.paper.h ? 'l' : 'p', compress: true });
    return waitImages(holder).then(function () {
      return pages.reduce(function (pr, el, i) {
        return pr.then(function () {
          return window.html2canvas(el, { scale: 1.6, backgroundColor: '#ffffff', useCORS: true, logging: false }).then(function (cv) {
            if (i > 0) pdf.addPage([form.paper.w, form.paper.h], form.paper.w > form.paper.h ? 'l' : 'p');
            pdf.addImage(cv.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, form.paper.w, form.paper.h);
          });
        });
      }, Promise.resolve());
    }).then(function () { holder.remove(); return pdf.output('blob'); }, function (e) { holder.remove(); throw e; });
  }

  /* ======================= specifications ======================= */

  var SPEC_ST = { pending: 'بانتظار المراجعة', approved: 'معتمد', rejected: 'مرفوض', reconsider: 'إعادة نظر' };
  var SPEC_COMP_NAMES = { socket: 'Socket', liner: 'Liner', suspension: 'Suspension', knee: 'Knee unit', foot: 'Foot', pylon: 'Pylon / tube', adapters1: 'Adapters', adapters2: 'Adapters',
    rotator: 'Rotator / shock absorber', cover: 'Cosmetic cover / foam', other1: 'Other', other2: 'Other' };
  var SPEC_COMP_AR = { socket: 'السوكت', liner: 'الليْنر', suspension: 'نظام التعليق', knee: 'مفصل الركبة', foot: 'القدم', pylon: 'الماسورة', adapters1: 'الوصلات / الأدابتر', adapters2: 'الوصلات / الأدابتر',
    rotator: 'روتيتور / ممتص صدمات', cover: 'كسوة تجميلية / فوم', other1: 'أخرى', other2: 'أخرى' };
  var SPEC_OPT_AR = { 'TSB': 'تحميل كلي', 'PTB': 'وتر الرضفة', 'Ischial containment': 'احتواء عظمة الجلوس', 'Quadrilateral': 'رباعي الأضلاع', 'Sub-ischial': 'تحت عظمة الجلوس',
    'Carbon lamination': 'لامينيشن كربون', 'Acrylic lamination': 'لامينيشن أكريليك', 'Polypropylene': 'بولي بروبلين', 'Flexible inner + frame': 'داخلي مرن + فريم' };
  var SPEC_DESIGNS = ['TSB', 'PTB', 'Ischial containment', 'Quadrilateral', 'Sub-ischial'];
  var SPEC_DEFS = ['Carbon lamination', 'Acrylic lamination', 'Polypropylene', 'Flexible inner + frame'];
  function specPill(st) { return '<span class="spill sp-' + esc(st) + '">' + esc(SPEC_ST[st] || st) + '</span>'; }
  function specValues(sp) {
    var d = clone(sp.data || {});
    d.clientName = sp.clientName; d.fileNo = sp.fileNo; d.date = sp.date;
    return d;
  }

  function viewSpecs() {
    var main = shell('specs');
    main.innerHTML = '<div class="row"><h1>التوصيف</h1><span class="spacer"></span><button class="btn primary" id="nsp">+ توصيف جديد</button></div>' +
      '<div class="row" style="margin:12px 0"><input class="i" id="sq" placeholder="بحث باسم العميل أو رقم الملف" style="flex:1;min-width:200px"></div>' +
      '<div class="chips" id="sst"></div><div id="sl"><div class="spinner"></div></div>';
    $('#nsp').onclick = function () { location.hash = '#/spec/new'; };
    var filter = S.specFilter || '';
    api('listSpecs').then(function (list) {
      function draw() {
        var q = ($('#sq').value || '').trim().toLowerCase();
        var base = list.filter(function (x) { return !q || (x.clientName + ' ' + x.fileNo).toLowerCase().indexOf(q) >= 0; });
        var counts = {}; base.forEach(function (x) { counts[x.status] = (counts[x.status] || 0) + 1; });
        var keys = ['pending', 'rejected', 'reconsider'].concat(isAdmin() ? ['approved'] : []);
        $('#sst').innerHTML = '<button class="chip' + (!filter ? ' on' : '') + '" data-f="">الكل <b>' + base.length + '</b></button>' +
          keys.map(function (k) { return '<button class="chip' + (filter === k ? ' on' : '') + '" data-f="' + k + '">' + SPEC_ST[k] + ' <b>' + (counts[k] || 0) + '</b></button>'; }).join('');
        $$('#sst .chip').forEach(function (b) { b.onclick = function () { filter = S.specFilter = b.dataset.f; draw(); }; });
        var rows = base.filter(function (x) { return !filter || x.status === filter; });
        $('#sl').innerHTML = !list.length ? '<div class="empty">لسه مفيش توصيفات</div>' : !rows.length ? '<div class="empty">مفيش توصيفات هنا</div>' :
          '<div class="spec-list">' + rows.map(function (x) {
            return '<div class="card spec-row" data-id="' + esc(x.id) + '"><span class="sic">📐</span><div class="t"><b>' + esc(x.clientName) + '</b>' +
              '<div class="muted small">' + (x.fileNo ? '<span class="ltr">' + esc(x.fileNo) + '</span> · ' : '') + '<span class="ltr">' + esc(F.fmtDate(x.date)) + '</span></div>' + (x.by ? '<div class="sby small">👤 عملها: <b>' + esc(x.by) + '</b></div>' : '') +
              ((x.status === 'rejected' || x.status === 'reconsider') && x.reason ? '<div class="sreason small">السبب: ' + esc(x.reason) + '</div>' : '') + '</div>' +
              specPill(x.status) + '</div>';
          }).join('') + '</div>';
        $$('.spec-row').forEach(function (el) { el.onclick = function () { location.hash = '#/spec/' + el.dataset.id; }; });
      }
      $('#sq').oninput = draw; draw();
    }).catch(function (e) { $('#sl').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  function viewSpec(id) {
    var main = shell('specs');
    main.innerHTML = '<div class="spinner"></div>';
    api('getSpec', { id: id }).then(function (sp) {
      var editable = sp.status !== 'approved';
      var A = isAdmin();
      var LOG = { create: 'اتعمل', edit: 'اتعدل واتبعت للمراجعة', approve: 'اتعتمد', reject: 'اترفض', reconsider: 'إعادة نظر', assign: 'اتحط في حالة', quote: 'اتعمله عرض سعر' };
      main.innerHTML =
        '<div class="case-head"><button class="back" id="bk" title="رجوع">→</button><div class="t"><h1>توصيف الطرف · ' + esc(sp.clientName) + '</h1>' +
        '<div class="fno">' + (sp.fileNo ? '<span class="ltr">' + esc(sp.fileNo) + '</span> · ' : '') + '<span class="ltr">' + esc(F.fmtDate(sp.date)) + '</span></div>' + (sp.by ? '<div class="sby">👤 عملها: <b>' + esc(sp.by) + '</b> · <span class="ltr">' + esc(fmtDT(sp.at)) + '</span></div>' : '') + '</div>' + specPill(sp.status) + '</div>' +
        ((sp.status === 'rejected' || sp.status === 'reconsider') && sp.reason ? '<div class="sbanner"><b>' + (sp.status === 'rejected' ? 'سبب الرفض' : 'سبب إعادة النظر') + ':</b> ' + esc(sp.reason) + '</div>' : '') +
        (sp.status === 'approved' ? '<div class="sbanner ok">✓ معتمد' + (sp.reviewedBy ? ' · ' + esc(sp.reviewedBy) : '') + ' · <span class="ltr">' + esc(fmtDT(sp.reviewedAt)) + '</span> — ظاهر للأدمن بس</div>' : '') +
        (sp.stockOut && sp.stockOut.length ? '<div class="sbanner stk"><b>📦 اتصرف من المخزن:</b> ' + sp.stockOut.map(function (l) { return esc(l.name) + ' × ' + l.qty + (l.unit ? ' ' + esc(l.unit) : ''); }).join(' · ') + '</div>' : '') +
        '<div class="actions-bar spec-actions">' +
        (A ? '<button class="btn ok" id="sap"' + (sp.status === 'pending' ? '' : ' disabled') + '>✓ اعتماد</button>' +
          '<button class="btn danger" id="srj"' + (sp.status === 'pending' ? '' : ' disabled') + '>✗ رفض</button>' +
          '<button class="btn" id="src"' + (sp.status === 'approved' ? '' : ' disabled') + '>↺ إعادة نظر</button><span class="sep"></span>' : '') +
        (editable ? '<button class="btn primary" id="sed">✎ تعديل الفورم</button>' : '') +
        '<button class="btn" id="spr">طباعة</button><button class="btn" id="spdf">تحميل PDF</button>' +
        (A ? '<button class="btn" id="sas">📎 ضيفه لحالة</button>' : '') +
        (A && sp.status === 'approved' ? '<button class="btn primary" id="sqt">💰 اعمل عرض سعر</button>' : '') +
        (A ? '<button class="btn danger" id="sdel">مسح</button>' : '') + '</div>' +
        '<div class="spec-view"><div class="preview-box" id="spv"></div><div class="card slog"><h4>السجل</h4>' + sp.log.slice().reverse().map(function (l) {
          return '<div class="lr"><span class="pill2">' + esc(LOG[l.a] || l.a) + '</span><div><div>' + esc(l.by) + (l.reason ? ' — ' + esc(l.reason) : '') + '</div><div class="muted small ltr">' + esc(fmtDT(l.at)) + '</div></div></div>';
        }).join('') + '</div></div>';
      var vals = specValues(sp);
      function drawPv() { var pv = $('#spv'); if (!pv) return; pv.innerHTML = ''; var w = Math.min(pv.clientWidth - 28, 760); F.FORMS.spec.pages.forEach(function (p) { pv.appendChild(F.renderPage(p, vals, w / p.w)); }); }
      drawPv(); window.onresize = drawPv;
      $('#bk').onclick = function () { location.hash = '#/specs'; };
      if ($('#sed')) $('#sed').onclick = function () { location.hash = '#/spec/' + sp.id + '/edit'; };
      $('#spr').onclick = function () { printForm('spec', vals); };
      $('#spdf').onclick = function () {
        var b = this; b.disabled = true; toast('بيتجهز…');
        makePdf('spec', vals).then(function (blob) {
          var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'توصيف الطرف - ' + sp.clientName + (sp.fileNo ? ' ' + sp.fileNo : '') + '.pdf';
          document.body.appendChild(a); a.click(); a.remove(); b.disabled = false;
        }).catch(function (e) { toast(e.message, true); b.disabled = false; });
      };
      function review(decision, reason) {
        return api('reviewSpec', { id: sp.id, decision: decision, reason: reason || '' }).then(function () { toast('اتحفظ'); viewSpec(sp.id); });
      }
      function askReason(title, decision, btnLabel) {
        var body = h('<div><label class="f"><span>السبب (لازم)</span><textarea class="i" name="reason" placeholder="اكتب إيه اللي محتاج يتعدل"></textarea></label></div>');
        openModal(title, body, [
          { label: btnLabel, cls: decision === 'reject' ? 'danger' : 'primary', onClick: function () {
            var r = $('[name=reason]', body).value.trim();
            if (!r) return Promise.reject(new Error('اكتب السبب'));
            return review(decision, r);
          } },
          { label: 'إلغاء' }
        ]);
        setTimeout(function () { var t = $('[name=reason]', body); if (t) t.focus(); }, 50);
      }
      if (A) {
        $('#sap').onclick = function () { var b = this; if (!confirmInline(b, (specHasStock(sp) ? 'هيتصرف من المخزن · ' : '') + 'دوس تاني للتأكيد')) return; b.disabled = true; review('approve').catch(function (e) { toast(e.message, true); b.disabled = false; }); };
        $('#srj').onclick = function () { askReason('رفض التوصيف', 'reject', 'رفض'); };
        $('#sas').onclick = function () { assignSpecToCase(sp); };
        if ($('#sqt')) $('#sqt').onclick = function () { location.hash = '#/quote/new/' + sp.id; };
        $('#src').onclick = function () { askReason('إعادة نظر في التوصيف', 'reconsider', 'إعادة نظر'); };
        $('#sdel').onclick = function () {
          openModal('مسح التوصيف', '<p>هيتمسح توصيف <b>' + esc(sp.clientName) + '</b>. ' + TRASH_NOTE() + ' متأكد؟</p>', [
            { label: 'أيوه امسح', cls: 'primary', onClick: function () { return api('deleteSpec', { id: sp.id }).then(function () { toast('اتمسح'); location.hash = '#/specs'; }); } },
            { label: 'لأ' }
          ]);
        };
      }
    }).catch(function (e) { main.innerHTML = '<div class="empty">' + esc(e.message) + '<div style="margin-top:12px"><a class="btn" href="#/specs">رجوع</a></div></div>'; });
  }

  // Admin picks a case; the specification is copied into that case's documents
  function assignSpecToCase(sp) {
    var body = h('<div><input class="i" id="acq" placeholder="ابحث باسم العميل أو رقم الملف"><div id="acl" class="pick-list"><div class="spinner"></div></div></div>');
    var cases = [], chosen = null;
    function draw() {
      var q = ($('#acq', body).value || '').trim().toLowerCase();
      var list = cases.filter(function (c) { return !q || (c.name + ' ' + c.fileNo).toLowerCase().indexOf(q) >= 0; }).slice(0, 60);
      $('#acl', body).innerHTML = list.length ? list.map(function (c) {
        return '<label class="pick' + (chosen === c.id ? ' on' : '') + '"><input type="radio" name="ac" value="' + esc(c.id) + '"' + (chosen === c.id ? ' checked' : '') + '><b>' + esc(c.name) + '</b> <span class="ltr muted">' + esc(c.fileNo) + '</span>' +
          (sp.caseId === c.id ? ' <span class="muted small">(متحط فيها قبل كده)</span>' : '') + '</label>';
      }).join('') : '<div class="muted">مفيش حالات بالبحث ده</div>';
      $$('[name=ac]', body).forEach(function (r) { r.onchange = function () { chosen = r.value; draw(); }; });
    }
    openModal('ضيف التوصيف لحالة', body, [
      { label: '📎 ضيفه للنماذج', cls: 'primary', onClick: function () {
        if (!chosen) return Promise.reject(new Error('اختار الحالة'));
        return api('specToCase', { id: sp.id, caseId: chosen }).then(function (r) {
          S.caseCache[r.caseId] = null; if (S.cur && S.cur.case.id === r.caseId) S.cur = null;
          toast(r.updated ? 'نسخة التوصيف اللي في الحالة اتحدثت ✓' : 'اتحط في نماذج الحالة ✓');
          viewSpec(sp.id);
        });
      } },
      { label: 'إلغاء' }
    ]);
    $('#acq', body).oninput = draw;
    (S.cases ? Promise.resolve(S.cases) : api('listCases')).then(function (list) {
      cases = list.map(function (c) { return { id: c.id, name: c.name, fileNo: c.fileNo }; });
      var m = cases.filter(function (c) { return c.id === sp.caseId || (sp.fileNo && c.fileNo === sp.fileNo); })[0];
      if (m) chosen = m.id;
      if (!m && sp.clientName) $('#acq', body).value = '';
      draw();
    }).catch(function (e) { $('#acl', body).innerHTML = '<div class="err">' + esc(e.message) + '</div>'; });
  }

  /* ======================= price quotations ======================= */

  function quoteValues(q) {
    var d = clone(q.data || {});
    d.clientName = q.clientName; d.fileNo = q.fileNo; d.date = q.date; d.number = q.number;
    d.beneficiary = q.beneficiary; d.terms = q.terms;
    d.totalText = q.total ? F.fmtMoney(q.total) + ' جنيه' : '';
    d.signName = ''; d.signDate = q.date;
    return d;
  }
  function drawQuotePv(id, vals) {
    var pv = $(id); if (!pv) return; pv.innerHTML = ''; var w = Math.min(pv.clientWidth - 28, 760);
    F.FORMS.quote.pages.forEach(function (p) { pv.appendChild(F.renderPage(p, vals, w / p.w)); });
  }

  function viewQuotes() {
    var main = shell('quotes');
    main.innerHTML = '<div class="row"><h1>عروض الأسعار</h1></div>' +
      (isAdmin() ? '<p class="muted">عرض السعر بيتعمل من توصيف معتمد (زرار «💰 اعمل عرض سعر» في صفحة التوصيف). إنت بتحدد مين من الموظفين يشوفه.</p>' : '<p class="muted">عروض الأسعار اللي اتبعتتلك.</p>') +
      '<input class="i" id="qq" placeholder="بحث باسم العميل أو الجهة أو الرقم"><div id="ql" style="margin-top:12px"><div class="spinner"></div></div>';
    api('listQuotes').then(function (list) {
      function draw() {
        var q = ($('#qq').value || '').trim().toLowerCase();
        var rows = list.filter(function (x) { return !q || (x.clientName + ' ' + x.fileNo + ' ' + x.beneficiary + ' ' + x.number).toLowerCase().indexOf(q) >= 0; });
        $('#ql').innerHTML = !list.length ? '<div class="empty">لسه مفيش عروض أسعار</div>' : !rows.length ? '<div class="empty">مفيش نتايج</div>' :
          '<div class="spec-list">' + rows.map(function (x) {
            return '<div class="card spec-row" data-id="' + esc(x.id) + '"><span class="sic">💰</span><div class="t"><b>' + esc(x.clientName) + '</b> <span class="ltr muted small">' + esc(x.number) + '</span>' +
              '<div class="muted small">' + (x.total ? esc(x.beneficiary) + ' · <b>' + F.fmtMoney(x.total) + ' جنيه</b>' : '<span class="spill sp-pending">لسه المبلغ متكتبش</span>') + ' · <span class="ltr">' + esc(F.fmtDate(x.date)) + '</span></div>' +
              (isAdmin() ? '<div class="sby small">👥 ' + (x.assigneeNames.length ? esc(x.assigneeNames.join('، ')) : '<span class="muted">مش متبعت لحد</span>') + '</div>' : '') + '</div></div>';
          }).join('') + '</div>';
        $$('#ql .spec-row').forEach(function (el) { el.onclick = function () { location.hash = '#/quote/' + el.dataset.id; }; });
      }
      $('#qq').oninput = draw; draw();
    }).catch(function (e) { $('#ql').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  function viewQuote(id) {
    var main = shell('quotes');
    main.innerHTML = '<div class="spinner"></div>';
    api('getQuote', { id: id }).then(function (q) {
      var A = isAdmin(), vals = quoteValues(q);
      main.innerHTML =
        '<div class="case-head"><button class="back" id="bk" title="رجوع">→</button><div class="t"><h1>عرض سعر · ' + esc(q.clientName) + ' <span class="ltr muted" style="font-size:16px">' + esc(q.number) + '</span></h1>' +
        '<div class="fno">' + (q.total ? esc(q.beneficiary) + ' · <b>' + F.fmtMoney(q.total) + ' جنيه</b>' : 'لسه المبلغ والجهة متكتبوش') + ' · <span class="ltr">' + esc(F.fmtDate(q.date)) + '</span></div>' +
        (A ? '<div class="sby">👥 بيشوفه: <b>' + (q.assigneeNames.length ? esc(q.assigneeNames.join('، ')) : 'محدش غيرك') + '</b>' + (q.filledBy ? ' · ✎ المبلغ كتبه: <b>' + esc(q.filledBy) + '</b>' : '') + '</div>' : '') + '</div></div>' +
        '<div class="actions-bar spec-actions">' + (A ? '<button class="btn primary" id="qed">✎ تعديل</button>' : '') +
        '<button class="btn' + (A ? '' : ' primary') + '" id="qpr">طباعة</button><button class="btn" id="qpdf">تحميل PDF</button>' +
        (A && q.specId ? '<a class="btn" href="#/spec/' + esc(q.specId) + '">📐 التوصيف</a>' : '') +
        (A ? '<button class="btn danger" id="qdel">مسح</button>' : '') + '</div>' +
        (A ? '' : '<div class="card qfill"><b>اكتب المبلغ والجهة</b><div class="muted small">المكونات والشروط بيحددها الأدمن.</div>' +
          '<div class="grid2"><label class="f"><span>الجهة المستفيدة</span><input class="i" id="qfb" list="qforgs" value="' + esc(q.beneficiary) + '"><datalist id="qforgs">' + (S.orgs || []).map(function (o) { return '<option value="' + esc(o.name) + '">'; }).join('') + '</datalist></label>' +
          '<label class="f"><span>إجمالي المبلغ (جنيه)</span><input class="i ltr" id="qft" inputmode="decimal" value="' + esc(q.total || '') + '"></label></div>' +
          '<button class="btn primary" id="qfs">حفظ</button></div>') +
        '<div class="preview-box" id="qpv" style="max-width:820px;margin:0 auto"></div>';
      function draw() { drawQuotePv('#qpv', vals); }
      if (!A) {
        var tt;
        var sync = function () {
          var n = Number(String($('#qft').value).replace(/[,\s]/g, '')) || 0;
          vals.beneficiary = $('#qfb').value; vals.totalText = n ? F.fmtMoney(n) + ' جنيه' : '';
          clearTimeout(tt); tt = setTimeout(draw, 80);
        };
        $('#qfb').oninput = sync; $('#qft').oninput = sync;
        $('#qfs').onclick = function () {
          var b = this; b.disabled = true;
          api('fillQuote', { id: q.id, beneficiary: $('#qfb').value, total: $('#qft').value }).then(function () { toast('اتحفظ ✓'); viewQuote(q.id); })
            .catch(function (e) { toast(e.message, true); b.disabled = false; });
        };
      }
      draw(); window.onresize = draw;
      $('#bk').onclick = function () { location.hash = '#/quotes'; };
      $('#qpr').onclick = function () { printForm('quote', vals); };
      $('#qpdf').onclick = function () {
        var b = this; b.disabled = true; toast('بيتجهز…');
        makePdf('quote', vals).then(function (blob) {
          var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'عرض سعر ' + q.number + ' - ' + q.clientName + '.pdf';
          document.body.appendChild(a); a.click(); a.remove(); b.disabled = false;
        }).catch(function (e) { toast(e.message, true); b.disabled = false; });
      };
      if (A) {
        $('#qed').onclick = function () { location.hash = '#/quote/' + q.id + '/edit'; };
        $('#qdel').onclick = function () {
          openModal('مسح عرض السعر', '<p>هيتمسح عرض السعر <b class="ltr">' + esc(q.number) + '</b>. ' + TRASH_NOTE() + '</p>', [
            { label: 'امسح', cls: 'primary', onClick: function () { return api('deleteQuote', { id: q.id }).then(function () { toast('اتمسح'); location.hash = '#/quotes'; }); } },
            { label: 'إلغاء' }
          ]);
        };
      }
    }).catch(function (e) { main.innerHTML = '<div class="empty">' + esc(e.message) + '<div style="margin-top:12px"><a class="btn" href="#/quotes">رجوع</a></div></div>'; });
  }

  function viewQuoteEditor(id, specId) {
    var main = shell('quotes');
    main.innerHTML = '<div class="spinner"></div>';
    Promise.all([id ? api('getQuote', { id: id }) : api('getSpec', { id: specId }), api('quoteSetup')]).then(function (r) {
      var src = r[0], setup = r[1];
      var q = id ? clone(src) : { specId: src.id, clientName: src.clientName, fileNo: src.fileNo, date: todayISO(), number: '', data: src.data,
        beneficiary: '', total: '', terms: setup.terms, assignees: [] };
      if (!id && src.caseId) { var c = (S.cases || []).filter(function (x) { return x.id === src.caseId; })[0]; if (c && c.orgId) q.beneficiary = orgName(c.orgId); }
      var orgs = (S.orgs || []).map(function (o) { return o.name; });
      main.innerHTML =
        '<div class="case-head"><button class="back" id="bk" title="رجوع">→</button><div class="t"><h1>' + (id ? 'تعديل عرض السعر' : 'عرض سعر جديد') + '</h1>' +
        '<div class="fno">' + esc(q.clientName) + (q.fileNo ? ' · <span class="ltr">' + esc(q.fileNo) + '</span>' : '') + ' · من التوصيف المعتمد</div></div>' +
        '<div class="actions-bar"><button class="btn primary" id="qsv">حفظ</button></div></div>' +
        '<div class="editor"><div class="card panel" id="qfp">' +
        '<fieldset><legend>عرض السعر</legend>' +
        '<p class="muted small" style="margin:0 0 6px">الجهة والمبلغ اختياري: لو سبتهم فاضيين، الموظف اللي هتختاره تحت هو اللي يكتبهم.</p>' +
        '<label class="f"><span>الجهة المستفيدة</span><input class="i" data-k="beneficiary" list="qorgs" value="' + esc(q.beneficiary) + '"><datalist id="qorgs">' + orgs.map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist></label>' +
        '<div class="grid2"><label class="f"><span>إجمالي المبلغ (جنيه)</span><input class="i ltr" data-k="total" inputmode="decimal" value="' + esc(q.total) + '"></label>' +
        '<label class="f"><span>التاريخ</span><input class="i" type="date" data-k="date" value="' + esc(q.date) + '"></label></div></fieldset>' +
        '<fieldset><legend>الشروط (صفحة 2)</legend><textarea class="i" data-k="terms" rows="10" style="line-height:1.8">' + esc(q.terms) + '</textarea>' +
        '<div class="row wrap" style="margin-top:6px"><button class="btn sm" id="qdef">↺ رجّع الشروط الأساسية</button><button class="btn sm" id="qsetdef">⭐ خلّي دي الشروط الأساسية</button></div></fieldset>' +
        '<fieldset><legend>مين من الموظفين يشوفه</legend>' + (setup.users.length ? setup.users.map(function (x) {
          return '<label class="chk"><input type="checkbox" name="qa" value="' + esc(x.id) + '"' + (q.assignees.indexOf(x.id) >= 0 ? ' checked' : '') + '>' + esc(x.name) + ' <span class="muted small">' + esc(ROLE[x.role] || '') + '</span></label>';
        }).join('') : '<div class="muted">مفيش موظفين</div>') +
        '<p class="muted small">اللي هتختاره هيظهرله تاب «عروض الأسعار» فيه العروض دي بس، للعرض والطباعة من غير تعديل.</p></fieldset>' +
        '</div><div class="preview"><div class="preview-box" id="qpv"></div></div></div>';
      var t;
      function vals() { return quoteValues({ data: q.data, clientName: q.clientName, fileNo: q.fileNo, date: q.date, number: q.number || 'QT-····', beneficiary: q.beneficiary, terms: q.terms, total: Number(String(q.total).replace(/[,\s]/g, '')) || 0 }); }
      function draw() { drawQuotePv('#qpv', vals()); }
      $('#qfp').addEventListener('input', function (e) { var k = e.target.dataset.k; if (!k) return; q[k] = e.target.value; clearTimeout(t); t = setTimeout(draw, 80); });
      $('#qdef').onclick = function () { api('quoteSetup').then(function (s2) { q.terms = s2.terms; $('[data-k=terms]').value = s2.terms; draw(); }); };
      $('#qsetdef').onclick = function () { var b = this; b.disabled = true; api('saveQuoteTerms', { terms: q.terms }).then(function () { toast('اتحفظت كشروط أساسية لعروض الأسعار الجاية ✓'); b.disabled = false; }).catch(function (e) { toast(e.message, true); b.disabled = false; }); };
      $('#bk').onclick = function () { location.hash = id ? '#/quote/' + id : '#/spec/' + specId; };
      $('#qsv').onclick = function () {
        var b = this; b.disabled = true;
        var assignees = $$('[name=qa]:checked').map(function (x) { return x.value; });
        api('saveQuote', { quote: { id: id || undefined, specId: q.specId, beneficiary: q.beneficiary, total: q.total, date: q.date, terms: q.terms, assignees: assignees } }).then(function (n) {
          toast('اتحفظ ✓'); location.hash = '#/quote/' + n.id;
        }).catch(function (e) { toast(e.message, true); b.disabled = false; });
      };
      draw(); window.onresize = draw;
    }).catch(function (e) { main.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  function specHasStock(sp) { var c = (sp.data || {}).comp || {}; return Object.keys(c).some(function (k) { return c[k] && c[k].item; }); }

  /* ======================= stock (shared with the staff app's warehouse) ======================= */

  function viewStock() {
    var main = shell('stock');
    main.innerHTML = '<div class="row"><h1>المخزن</h1><span class="spacer"></span><button class="btn" id="srl">↻ تحديث</button></div>' +
      '<p class="muted">نفس مخزن أبلكيشن الموظفين: أي إضافة أو صرف هنا بيظهر هناك على طول. اعتماد التوصيف بيصرف الأصناف اللي فيه.</p>' +
      '<input class="i" id="sq" placeholder="بحث بالاسم أو الكود أو الفئة"><div class="row wrap chips" id="sk"></div><div id="sl"><div class="spinner"></div></div>';
    var items = [], q = '', only = S.stockOnly || '';
    function draw() {
      var low = items.filter(function (x) { return x.min > 0 && x.qty <= x.min; }).length;
      $('#sk').innerHTML = '<button class="chip' + (!only ? ' on' : '') + '" data-f="">الكل <b>' + items.length + '</b></button>' +
        '<button class="chip' + (only === 'low' ? ' on' : '') + '" data-f="low">قرب يخلص <b>' + low + '</b></button>' +
        '<button class="chip' + (only === 'zero' ? ' on' : '') + '" data-f="zero">خلصان <b>' + items.filter(function (x) { return x.qty <= 0; }).length + '</b></button>';
      $$('#sk .chip').forEach(function (b) { b.onclick = function () { only = S.stockOnly = b.dataset.f; draw(); }; });
      var ql = q.toLowerCase();
      var list = items.filter(function (x) {
        if (only === 'low' && !(x.min > 0 && x.qty <= x.min)) return false;
        if (only === 'zero' && x.qty > 0) return false;
        return !ql || (x.name + ' ' + x.code + ' ' + x.cat + ' ' + x.kind + ' ' + x.place).toLowerCase().indexOf(ql) >= 0;
      });
      if (!list.length) { $('#sl').innerHTML = '<div class="empty">' + (items.length ? 'مفيش أصناف بالبحث ده' : 'المخزن فاضي. الأصناف بتتضاف من أبلكيشن الموظفين') + '</div>'; return; }
      $('#sl').innerHTML = '<div class="tbl-wrap"><table class="t stock-t"><tr><th>الصنف</th><th>الكود</th><th>الفئة</th><th>الكمية</th><th>المكان</th><th></th></tr>' + list.map(function (x) {
        var cls = x.qty <= 0 ? 'zero' : x.min > 0 && x.qty <= x.min ? 'low' : '';
        return '<tr><td><b>' + esc(x.name) + '</b>' + (x.kind ? '<div class="muted small">' + esc(x.kind) + '</div>' : '') + '</td><td class="ltr">' + esc(x.code) + '</td><td>' + esc(x.cat) + '</td>' +
          '<td><span class="sq ' + cls + '">' + x.qty + (x.unit ? ' ' + esc(x.unit) : '') + '</span>' + (x.min ? '<div class="muted small">الحد الأدنى ' + x.min + '</div>' : '') + '</td><td>' + esc(x.place) + '</td>' +
          '<td style="white-space:nowrap"><button class="btn sm" data-mv="in" data-c="' + esc(x.code) + '">+ إضافة</button> <button class="btn sm" data-mv="out" data-c="' + esc(x.code) + '"' + (x.qty > 0 ? '' : ' disabled') + '>− صرف</button> <button class="btn sm ghost" data-lg="' + esc(x.code) + '">الحركة</button></td></tr>';
      }).join('') + '</table></div>';
      $$('#sl [data-mv]').forEach(function (b) { b.onclick = function () { move(b.dataset.mv, items.filter(function (x) { return x.code === b.dataset.c; })[0]); }; });
      $$('#sl [data-lg]').forEach(function (b) { b.onclick = function () { showLog(items.filter(function (x) { return x.code === b.dataset.lg; })[0]); }; });
    }
    function load() {
      $('#sl').innerHTML = '<div class="spinner"></div>';
      api('stockList').then(function (r) { items = r; draw(); }).catch(function (e) { $('#sl').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
    }
    function move(type, x) {
      var body = h('<div><p><b>' + esc(x.name) + '</b> · الموجود دلوقتي: ' + x.qty + (x.unit ? ' ' + esc(x.unit) : '') + '</p>' +
        '<label class="f"><span>الكمية</span><input class="i ltr" name="qty" inputmode="decimal"></label>' +
        '<label class="f"><span>ملاحظة' + (type === 'out' ? ' (اتصرف لمين / ليه)' : ' (جاي منين)') + '</span><input class="i" name="note"></label></div>');
      openModal(type === 'in' ? 'إضافة للمخزن' : 'صرف من المخزن', body, [
        { label: type === 'in' ? '+ إضافة' : '− صرف', cls: 'primary', onClick: function () {
          return api('stockMove', { code: x.code, type: type, qty: $('[name=qty]', body).value, note: $('[name=note]', body).value }).then(function (r) {
            x.qty = r.qty; toast('اتسجل ✓'); draw();
          });
        } },
        { label: 'إلغاء' }
      ]);
      setTimeout(function () { $('[name=qty]', body).focus(); }, 50);
    }
    function showLog(x) {
      openModal('حركة · ' + x.name, '<div id="slg"><div class="spinner"></div></div>', [{ label: 'قفل' }]);
      api('stockLog', { code: x.code }).then(function (rows) {
        $('#slg').innerHTML = rows.length ? '<div class="tbl-wrap"><table class="t"><tr><th>التاريخ</th><th>الحركة</th><th>الكمية</th><th>بعد</th><th>بواسطة</th><th>ملاحظة</th></tr>' + rows.map(function (l) {
          return '<tr><td class="ltr">' + esc(l.at) + '</td><td>' + esc(l.type) + '</td><td>' + l.qty + '</td><td>' + l.after + '</td><td>' + esc(l.by) + '</td><td>' + esc(l.note) + '</td></tr>';
        }).join('') + '</table></div>' : '<div class="empty">لسه مفيش حركة</div>';
      }).catch(function (e) { $('#slg').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
    }
    $('#sq').oninput = function () { q = this.value.trim(); draw(); };
    $('#srl').onclick = load;
    load();
  }

  function viewSpecEditor(id) {
    var main = shell('specs');
    main.innerHTML = '<div class="spinner"></div>';
    Promise.all([id ? api('getSpec', { id: id }) : Promise.resolve(null), api('stockList').catch(function () { return null; })]).then(function (r) {
      var sp = r[0], STOCK = r[1] || [];
      var stockBy = {}; STOCK.forEach(function (x) { stockBy[x.code] = x; });
      function itemSelect(k, c) {
        var cats = {}, order = [];
        STOCK.forEach(function (x) { var g = x.cat || x.kind || 'أصناف'; if (!cats[g]) { cats[g] = []; order.push(g); } cats[g].push(x); });
        var manual = !c.item && c.brand;
        if (c.item && !stockBy[c.item]) order.unshift('__gone');
        return '<select class="i sitem" data-comp="' + k + '"><option value="">— اختار من المخزن —</option>' +
          (c.item && !stockBy[c.item] ? '<option value="' + esc(c.item) + '" selected>' + esc(c.brand || c.item) + ' (مش موجود في المخزن دلوقتي)</option>' : '') +
          order.filter(function (g) { return g !== '__gone'; }).map(function (g) {
            return '<optgroup label="' + esc(g) + '">' + cats[g].map(function (x) {
              return '<option value="' + esc(x.code) + '"' + (c.item === x.code ? ' selected' : '') + (x.qty > 0 || c.item === x.code ? '' : ' disabled') + '>' + esc(x.name) + ' — متاح ' + x.qty + (x.unit ? ' ' + esc(x.unit) : '') + '</option>';
            }).join('') + '</optgroup>';
          }).join('') +
          '<option value="__manual"' + (manual ? ' selected' : '') + '>✎ صنف مش في المخزن (اكتبه بإيدك)</option></select>' +
          '<input class="i ltr sman" data-k="comp.' + k + '.brand" placeholder="Brand / model" value="' + esc(c.brand) + '"' + (manual ? '' : ' hidden') + '>';
      }
      if (sp && sp.status === 'approved') { location.hash = '#/spec/' + sp.id; return; }
      var d = sp ? clone(sp.data || {}) : {};
      d.comp = d.comp || {};
      F.SPEC_COMPONENTS.forEach(function (k) { d.comp[k] = d.comp[k] || { brand: '', code: '', size: '', qty: '', notes: '' }; });
      var st = { caseId: sp ? sp.caseId : '', clientName: sp ? sp.clientName : '', fileNo: sp ? sp.fileNo : '', date: sp ? sp.date : todayISO() };
      if (!sp) { d.signName = S.user.name; d.signDate = todayISO(); }
      function radios(k, opts, other) {
        return '<div class="row wrap">' + opts.map(function (o) {
          return '<label class="chk"><input type="radio" name="r_' + k + '" data-k="' + k + '" value="' + esc(o) + '"' + (d[k] === o ? ' checked' : '') + '>' + esc(o) + (SPEC_OPT_AR[o] ? ' · ' + SPEC_OPT_AR[o] : '') + '</label>';
        }).join('') + '</div>' + (other ? sinp('Other · أخرى', other, d[other]) : '');
      }
      function sinp(label, k, v, o) { o = o || {}; return '<label class="f"><span>' + label + '</span><input class="i' + (o.ltr ? ' ltr' : '') + '" data-k="' + k + '"' + (o.type ? ' type="' + o.type + '"' : '') + ' value="' + esc(v == null ? '' : v) + '"></label>'; }
      main.innerHTML =
        '<div class="case-head"><button class="back" id="bk" title="رجوع">→</button><div class="t"><h1>' + (sp ? 'تعديل التوصيف' : 'توصيف جديد') + '</h1><div class="fno">Prosthesis Specification · توصيف الطرف الصناعي</div></div>' +
        '<div class="actions-bar"><button class="btn primary" id="ssv">' + (sp ? 'حفظ وإرسال للمراجعة' : 'حفظ وإرسال للمراجعة') + '</button></div></div>' +
        (sp && sp.reason ? '<div class="sbanner"><b>' + (sp.status === 'reconsider' ? 'سبب إعادة النظر' : 'سبب الرفض') + ':</b> ' + esc(sp.reason) + '</div>' : '') +
        '<div class="editor"><div class="card panel" id="sfp">' +
        '<fieldset><legend>Client · العميل</legend>' +
        '<div class="grid2">' + sinp('Client name · اسم العميل', 'clientName', st.clientName) + sinp('File no. · رقم الملف', 'fileNo', st.fileNo, { ltr: 1 }) + '</div>' + sinp('Date · التاريخ', 'date', st.date, { type: 'date' }) + '</fieldset>' +
        '<fieldset><legend>Components · المكونات</legend>' + F.SPEC_COMPONENTS.map(function (k) {
          var c = d.comp[k];
          return '<div class="scomp"><b>' + SPEC_COMP_NAMES[k] + ' · ' + SPEC_COMP_AR[k] + '</b><div class="scgrid">' +
            '<div class="sbrand">' + itemSelect(k, c) + '</div>' +
            ['code', 'size', 'qty', 'notes'].map(function (f) {
              return '<input class="i ltr" data-k="comp.' + k + '.' + f + '" placeholder="' + { code: 'Code', size: 'Size', qty: 'Qty', notes: 'Notes · ملاحظات' }[f] + '" value="' + esc(c[f]) + '"' + (f === 'code' && c.item ? ' readonly' : '') + '>';
            }).join('') + '</div></div>';
        }).join('') + '</fieldset>' +
        '<fieldset><legend>Signature · التوقيع</legend><div class="grid2">' + sinp('Signature (name) · التوقيع (الاسم)', 'signName', d.signName) + sinp('Date · التاريخ', 'signDate', d.signDate, { type: 'date' }) + '</div></fieldset>' +
        '</div><div class="preview"><div class="preview-box" id="spv"></div></div></div>';
      var panel = $('#sfp');
      function vals() { var v = clone(d); v.clientName = st.clientName; v.fileNo = st.fileNo; v.date = st.date; return v; }
      var t;
      function drawPv() { var pv = $('#spv'); if (!pv) return; pv.innerHTML = ''; var w = Math.min(pv.clientWidth - 28, 760); F.FORMS.spec.pages.forEach(function (p) { pv.appendChild(F.renderPage(p, vals(), w / p.w)); }); }
      panel.addEventListener('input', function (e) {
        var k = e.target.dataset.k; if (!k) return;
        if (e.target.type === 'radio' && !e.target.checked) return;
        if (k === 'clientName' || k === 'fileNo' || k === 'date') st[k] = e.target.value; else setPath(d, k, e.target.value);
        clearTimeout(t); t = setTimeout(drawPv, 60);
      });
      panel.addEventListener('change', function (e) {
        if (e.target.classList.contains('sitem')) {
          var k = e.target.dataset.comp, c = d.comp[k], v = e.target.value, box = e.target.closest('.scomp');
          var man = $('.sman', box), code = $('[data-k="comp.' + k + '.code"]', box), qty = $('[data-k="comp.' + k + '.qty"]', box);
          if (v === '__manual') { c.item = ''; man.hidden = false; code.readOnly = false; man.focus(); }
          else {
            man.hidden = true;
            var it = stockBy[v];
            c.item = v; c.brand = it ? it.name : (v ? c.brand : '');
            c.code = v; code.value = v; code.readOnly = !!v;
            if (v && !c.qty) { c.qty = '1'; qty.value = '1'; }
            if (!v) { c.brand = ''; man.value = ''; }
          }
          drawPv();
        }
        if (e.target.type === 'radio') drawPv();
      });
      $('#bk').onclick = function () { location.hash = sp ? '#/spec/' + sp.id : '#/specs'; };
      $('#ssv').onclick = function () {
        var b = this;
        if (!st.clientName.trim()) { toast('اكتب اسم العميل', true); return; }
        b.disabled = true;
        api('saveSpec', { spec: { id: sp ? sp.id : undefined, caseId: st.caseId, clientName: st.clientName, fileNo: st.fileNo, date: st.date, data: d } }).then(function (n) {
          toast('اتبعت للمراجعة ✓'); location.hash = '#/spec/' + n.id;
        }).catch(function (e) { toast(e.message, true); b.disabled = false; });
      };
      drawPv(); window.onresize = drawPv;
    }).catch(function (e) { main.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  /* ======================= admin: orgs ======================= */

  function viewOrgs() {
    var main = shell('orgs');
    main.innerHTML = '<div class="row"><h1>الجهات</h1><span class="spacer"></span><button class="btn primary" id="no">+ جهة جديدة</button></div>' +
      '<p class="muted">كل جهة ليها يوزرز بتشوف حالاتها بس. اعمل الجهة هنا، وبعدين اعملها يوزر من صفحة المستخدمين.</p><div id="ol"><div class="spinner"></div></div>';
    $('#no').onclick = function () { orgModal({}); };
    Promise.all([api('listOrgs'), api('listUsers'), S.cases ? Promise.resolve(S.cases) : api('listCases')]).then(function (r) {
      S.orgs = r[0].map(function (o) { return { id: o.id, name: o.name, phone: o.phone, active: o.active === 'true' }; });
      S.cases = r[2];
      var orgs = r[0], users = r[1], cases = r[2];
      if (!orgs.length) { $('#ol').innerHTML = '<div class="empty">لسه مفيش جهات</div>'; return; }
      $('#ol').innerHTML = '<div class="tbl-wrap"><table class="t"><tr><th>الجهة</th><th>تليفون</th><th>الحالات</th><th>اليوزرز</th><th>الحالة</th><th></th></tr>' + orgs.map(function (o) {
        return '<tr><td><b>' + esc(o.name) + '</b>' + (o.notes ? '<div class="muted small">' + esc(o.notes) + '</div>' : '') + '</td><td class="ltr" style="text-align:right">' + esc(o.phone) + '</td>' +
          '<td>' + cases.filter(function (c) { return c.orgId === o.id; }).length + '</td>' +
          '<td>' + users.filter(function (u) { return u.orgId === o.id; }).length + '</td>' +
          '<td>' + (o.active === 'true' ? '<span class="chip s4">شغالة</span>' : '<span class="chip s6">موقوفة</span>') + '</td>' +
          '<td style="white-space:nowrap"><button class="btn sm" data-id="' + esc(o.id) + '">تعديل</button> <button class="btn sm danger" data-del="' + esc(o.id) + '">مسح</button></td></tr>';
      }).join('') + '</table></div>';
      $$('#ol button[data-id]').forEach(function (b) { b.onclick = function () { orgModal(orgs.filter(function (o) { return o.id === b.dataset.id; })[0]); }; });
      $$('#ol button[data-del]').forEach(function (b) {
        b.onclick = function () {
          var o = orgs.filter(function (x) { return x.id === b.dataset.del; })[0];
          var nc = cases.filter(function (c) { return c.orgId === o.id; }).length;
          var nu = users.filter(function (x) { return x.orgId === o.id; }).length;
          openModal('مسح الجهة', '<p>هتتمسح جهة <b>' + esc(o.name) + '</b>. ' + TRASH_NOTE() + '</p><ul style="margin:0;padding-inline-start:20px;line-height:1.9">' +
            '<li>' + (nu ? 'يوزرز الجهة (' + nu + ') هيتمسحوا ومش هيقدروا يدخلوا تاني' : 'الجهة ملهاش يوزرز') + '</li>' +
            '<li>' + (nc ? 'حالاتها (' + nc + ') <b>مش هتتمسح</b>، هتفضل موجودة وتبقى «بدون جهة»' : 'الجهة ملهاش حالات') + '</li></ul>', [
            { label: 'امسح', cls: 'primary', onClick: function () { return api('deleteOrg', { id: o.id }).then(function () { S.cases = null; toast('اتمسحت'); viewOrgs(); }); } },
            { label: 'إلغاء' }
          ]);
        };
      });
    }).catch(function (e) { $('#ol').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  function orgModal(o) {
    var body = h('<div style="display:grid;gap:12px">' +
      '<label class="f"><span>اسم الجهة *</span><input class="i" name="name" value="' + esc(o.name || '') + '"></label>' +
      '<label class="f"><span>تليفون</span><input class="i ltr" name="phone" value="' + esc(o.phone || '') + '"></label>' +
      '<label class="f"><span>ملاحظات</span><textarea class="i" name="notes">' + esc(o.notes || '') + '</textarea></label>' +
      '<label class="chk"><input type="checkbox" name="active"' + (o.id && o.active !== 'true' ? '' : ' checked') + '>الجهة شغالة (لو شلتها، يوزرز الجهة مش هيقدروا يدخلوا)</label></div>');
    openModal(o.id ? 'تعديل الجهة' : 'جهة جديدة', body, [
      {
        label: 'حفظ', cls: 'primary', onClick: function () {
          return api('saveOrg', { org: { id: o.id, name: $('[name=name]', body).value, phone: $('[name=phone]', body).value, notes: $('[name=notes]', body).value, active: $('[name=active]', body).checked } })
            .then(function () { toast('اتحفظ'); viewOrgs(); });
        }
      },
      { label: 'إلغاء' }
    ]);
  }

  /* ======================= admin: users ======================= */

  function viewUsers() {
    var main = shell('users');
    main.innerHTML = '<div class="row"><h1>المستخدمين</h1><span class="spacer"></span><button class="btn primary" id="nu">+ مستخدم جديد</button></div>' +
      '<p class="muted"><b>أدمن</b>: كل حاجة · <b>موظف</b>: بتختار صلاحياته (تعديل، صور وفيديوهات، مسح) · <b>جهة</b>: يشوف حالات جهته بس من غير تعديل · <b>توصيف</b>: يشوف صفحة التوصيف بس ويملا فورم توصيف الطرف</p><div id="ul"><div class="spinner"></div></div>';
    $('#nu').onclick = function () { userModal({ role: 'staff' }); };
    Promise.all([api('listUsers'), api('listOrgs')]).then(function (r) {
      S.orgs = r[1].map(function (o) { return { id: o.id, name: o.name, phone: o.phone, active: o.active === 'true' }; });
      var users = r[0];
      $('#ul').innerHTML = '<div class="tbl-wrap"><table class="t"><tr><th>الاسم</th><th>اسم المستخدم</th><th>النوع</th><th>الجهة / الصلاحيات</th><th>الحالة</th><th></th></tr>' + users.map(function (u) {
        return '<tr><td><b>' + esc(u.name) + '</b></td><td class="ltr" style="text-align:right">' + esc(u.username) + '</td><td>' + ROLE[u.role] + '</td><td>' + (u.role === 'org' ? esc(orgName(u.orgId)) : permText(u)) + '</td>' +
          '<td>' + (u.active ? '<span class="chip s4">شغال</span>' : '<span class="chip s6">موقوف</span>') + '</td><td style="white-space:nowrap"><button class="btn sm" data-id="' + esc(u.id) + '">تعديل</button> ' +
          (u.id === S.user.id ? '' : '<button class="btn sm danger" data-del="' + esc(u.id) + '">مسح</button>') + '</td></tr>';
      }).join('') + '</table></div>';
      $$('#ul button[data-id]').forEach(function (b) { b.onclick = function () { userModal(users.filter(function (u) { return u.id === b.dataset.id; })[0]); }; });
      $$('#ul button[data-del]').forEach(function (b) {
        b.onclick = function () {
          var u = users.filter(function (x) { return x.id === b.dataset.del; })[0];
          openModal('مسح المستخدم', '<p>هيتمسح حساب <b>' + esc(u.name) + '</b> (<span class="ltr">' + esc(u.username) + '</span>) ومش هيقدر يدخل تاني. الحالات والنماذج اللي عملها هتفضل زي ما هي. ' + TRASH_NOTE() + '</p>', [
            { label: 'امسح', cls: 'primary', onClick: function () { return api('deleteUser', { id: u.id }).then(function () { toast('اتمسح'); viewUsers(); }); } },
            { label: 'إلغاء' }
          ]);
        };
      });
    }).catch(function (e) { $('#ul').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  var PERM_LIST = [
    ['edit', 'تعديل الحالات والنماذج', 'يعمل حالات ويعدّل بياناتها ومرحلتها والمتابعات والصيانة، ويعمل ويعدّل النماذج. من غيرها: يشوف الحالات بس من غير النماذج'],
    ['media', 'الصور والفيديوهات', 'يرفع صور وفيديوهات، ويغيّر أساميها، ويحدد اللي يظهر للجهة'],
    ['del', 'المسح', 'يمسح حالات ونماذج وصور وصيانة (بتروح المحذوفات)']];
  function permText(u) {
    if (u.role === 'admin') return '<span class="muted small">كل حاجة</span>';
    if (u.role !== 'staff') return '';
    var ps = u.perms || [];
    return ps.length ? PERM_LIST.filter(function (p) { return ps.indexOf(p[0]) >= 0; }).map(function (p) { return '<span class="chip">' + p[1] + '</span>'; }).join(' ') : '<span class="chip s6">مشاهدة الحالات بس</span>';
  }

  function userModal(u) {
    var body = h('<div style="display:grid;gap:12px">' +
      '<label class="f"><span>الاسم</span><input class="i" name="name" value="' + esc(u.name || '') + '"></label>' +
      '<label class="f"><span>اسم المستخدم (إنجليزي)</span><input class="i ltr" name="username" autocapitalize="none" value="' + esc(u.username || '') + '"></label>' +
      '<label class="f"><span>النوع</span><select class="i" name="role"><option value="staff">موظف</option><option value="org">جهة</option><option value="spec">توصيف</option><option value="stock">مخزن</option><option value="report">تقارير</option><option value="admin">أدمن</option></select></label>' +
      '<label class="f" id="orgF"><span>الجهة</span><select class="i" name="orgId"><option value="">اختار الجهة</option>' +
      S.orgs.map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="f"><span>' + (u.id ? 'باسورد جديد (سيبه فاضي لو مش عايز تغيّره)' : 'الباسورد (6 حروف على الأقل)') + '</span>' +
      '<div class="row" style="flex-wrap:nowrap"><input class="i ltr" name="password" autocomplete="new-password"><button type="button" class="btn sm" id="gen">توليد</button></div></label>' +
      '<fieldset id="permF"><legend>صلاحيات الموظف</legend>' + PERM_LIST.map(function (p) {
        var on = (u.perms || ['edit', 'media']).indexOf(p[0]) >= 0;
        return '<label class="chk"><input type="checkbox" name="perm" value="' + p[0] + '"' + (on ? ' checked' : '') + '><span><b>' + p[1] + '</b><br><span class="muted small">' + p[2] + '</span></span></label>';
      }).join('') + '</fieldset>' +
      '<label class="chk"><input type="checkbox" name="active"' + (u.id && !u.active ? '' : ' checked') + '>الحساب شغال</label></div>');
    $('[name=role]', body).value = u.role || 'staff';
    $('[name=orgId]', body).value = u.orgId || '';
    function sync() { var r = $('[name=role]', body).value; $('#orgF', body).style.display = r === 'org' ? '' : 'none'; $('#permF', body).style.display = r === 'staff' ? '' : 'none'; }
    $('[name=role]', body).onchange = sync; sync();
    $('#gen', body).onclick = function () {
      var c = 'abcdefghjkmnpqrstuvwxyz23456789', s = '';
      var arr = new Uint32Array(10); (window.crypto || window.msCrypto).getRandomValues(arr);
      for (var i = 0; i < 10; i++) s += c[arr[i] % c.length];
      $('[name=password]', body).value = s;
    };
    openModal(u.id ? 'تعديل المستخدم' : 'مستخدم جديد', body, [
      {
        label: 'حفظ', cls: 'primary', onClick: function () {
          var x = { id: u.id, name: $('[name=name]', body).value, username: $('[name=username]', body).value, role: $('[name=role]', body).value,
            orgId: $('[name=orgId]', body).value, password: $('[name=password]', body).value, active: $('[name=active]', body).checked,
            perms: $$('[name=perm]', body).filter(function (c) { return c.checked; }).map(function (c) { return c.value; }) };
          if (x.role === 'staff' && !x.perms.length) x.perms = ['none'];
          return api('saveUser', { user: x }).then(function () {
            toast('اتحفظ' + (x.password ? ' — ابعت اليوزر والباسورد للشخص بنفسك' : ''));
            viewUsers();
          });
        }
      },
      { label: 'إلغاء' }
    ]);
  }

  /* ======================= settings / account ======================= */

  function viewSettings() {
    var main = shell('settings');
    main.innerHTML = '<h1>الإعدادات</h1><div class="card" style="margin-top:16px;max-width:560px"><h2>الترقيم الأوتوماتيك</h2>' +
      '<p class="muted small">اكتب <b>آخر رقم ملف</b> استخدمته في الورق، والأبلكيشن هيكمل من الرقم اللي بعده. النماذج كلها بتاخد رقم ملف الحالة: إقرار التسليم وكارت الضمان بنفس الرقم (Q-0001)، والإيصالات بالترتيب (Q-0001-1، Q-0001-2…).</p><div id="cn"><div class="spinner"></div></div></div>';
    api('getCounters').then(function (c) {
      $('#cn').innerHTML = '<div class="grid3">' +
        '<label class="f"><span>آخر رقم ملف</span><input class="i ltr" type="number" min="0" name="file" value="' + c.file + '"></label></div>' +
        '<div class="row" style="margin-top:14px"><button class="btn primary" id="sc">حفظ</button></div>';
      $('#sc').onclick = function () {
        var b = this; b.disabled = true;
        api('setCounters', { file: $('[name=file]').value })
          .then(function () { toast('اتحفظ'); b.disabled = false; }).catch(function (e) { toast(e.message, true); b.disabled = false; });
      };
    }).catch(function (e) { $('#cn').innerHTML = esc(e.message); });
  }

  /* ======================= trash (owner only) ======================= */

  function TRASH_NOTE() {
    return S.user.isOwner ? 'وهيتنقل للمحذوفات وتقدر ترجّعه من هناك.' : 'وهيتنقل للمحذوفات، وصاحب الحساب بس اللي يقدر يرجّعه.';
  }

  var TRASH_ICON = { case: '📁', media: '🖼️', doc: '📄', user: '👤', org: '🏢', maint: '🔧', spec: '📐', quote: '💰' };

  function viewTrash() {
    var main = shell('trash');
    main.innerHTML = '<div class="row"><h1>المحذوفات</h1><span class="spacer"></span><button class="btn danger" id="tall" style="display:none">🗑 مسح الكل نهائي</button></div>' +
      '<p class="muted">أي حاجة بتتمسح من الأبلكيشن بتيجي هنا، وإنت بس اللي شايف الصفحة دي. الصور والفيديوهات والنماذج بتفضل في سلة Drive لمدة 30 يوم بس، فرجّعها قبل كده.</p>' +
      '<div id="tl"><div class="spinner"></div></div>';
    api('listTrash').then(function (items) {
      if (!items.length) { $('#tl').innerHTML = '<div class="empty">المحذوفات فاضية</div>'; return; }
      var all = $('#tall'); all.style.display = ''; all.textContent = '🗑 مسح الكل نهائي (' + items.length + ')';
      all.onclick = function () {
        openModal('مسح كل المحذوفات نهائي', '<p>هيتمسح <b>' + items.length + '</b> عنصر من المحذوفات، ومش هتقدر ترجّع أي حاجة فيهم تاني. متأكد؟</p>', [
          { label: 'أيوه امسح الكل نهائي', cls: 'danger', onClick: function () { return api('emptyTrash').then(function (r) { toast('اتمسح ' + r.removed + ' عنصر نهائي'); viewTrash(); }); } },
          { label: 'إلغاء' }
        ]);
      };
      $('#tl').innerHTML = '<div class="doc-list">' + items.map(function (t) {
        var days = Math.floor((Date.now() - new Date(t.at)) / 86400000);
        var warn = (t.kind === 'case' || t.kind === 'media' || t.kind === 'doc' || t.kind === 'maint') && days >= 23
          ? '<span class="chip vis-off">فاضل ' + Math.max(0, 30 - days) + ' يوم والملفات تتمسح من Drive</span>' : '';
        return '<div class="doc-row trash-row" data-id="' + esc(t.id) + '"><span class="ic">' + (TRASH_ICON[t.kind] || '🗑️') + '</span>' +
          '<div style="flex:1;min-width:200px"><div class="nm">' + esc(t.label) + ' <span class="chip">' + esc(t.kindName) + '</span> ' + warn + '</div>' +
          '<div class="muted small">اتمسح ' + esc(fmtDT(t.at)) + (t.by ? ' · بواسطة ' + esc(t.by) : '') + '</div></div>' +
          '<button class="btn sm primary" data-act="restore">↩︎ استرجاع</button>' +
          '<button class="btn sm danger" data-act="purge">مسح نهائي</button></div>';
      }).join('') + '</div>';
      $$('#tl .trash-row').forEach(function (row) {
        var t = items.filter(function (x) { return x.id === row.dataset.id; })[0];
        $('[data-act=restore]', row).onclick = function () {
          var b = this; b.disabled = true; b.textContent = 'بيترجع…';
          api('restoreTrash', { id: t.id }).then(function (res) {
            S.cases = null; S.caseCache = {}; S.cur = null;
            if (res.lostFiles) toast('اترجع، بس ' + res.lostFiles + ' ملف كانوا اتمسحوا من Drive نهائي', true);
            else if (res.renumbered && res.renumbered.length) toast('اترجع ✓ — رقمه كان اتاخد لحالة تانية، فبقى ' + res.renumbered.join('، '), true);
            else toast('اترجع ✓');
            if (t.kind === 'org' || t.kind === 'user') api('me').then(function (d) { S.orgs = d.orgs; }).catch(function () { /* ignore */ });
            viewTrash();
          }).catch(function (e) { toast(e.message, true); b.disabled = false; b.textContent = '↩︎ استرجاع'; });
        };
        $('[data-act=purge]', row).onclick = function () {
          openModal('مسح نهائي', '<p><b>' + esc(t.label) + '</b> هيتمسح من المحذوفات ومش هتقدر ترجّعه تاني. متأكد؟</p>', [
            { label: 'امسح نهائي', cls: 'primary', onClick: function () { return api('purgeTrash', { id: t.id }).then(function () { toast('اتمسح نهائي'); viewTrash(); }); } },
            { label: 'إلغاء' }
          ]);
        };
      });
    }).catch(function (e) { $('#tl').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }

  function viewAccount() {
    var main = shell('account');
    main.innerHTML = '<h1>حسابي</h1><div class="card" style="margin-top:16px;max-width:460px;display:grid;gap:12px">' +
      '<div><div class="muted small">الاسم</div>' + esc(S.user.name) + '</div><div><div class="muted small">اسم المستخدم</div><span class="ltr">' + esc(S.user.username) + '</span></div>' +
      '<h2 style="margin-top:8px">تغيير الباسورد</h2>' +
      '<label class="f"><span>الباسورد الحالي</span><input class="i ltr" type="password" id="op" autocomplete="current-password"></label>' +
      '<label class="f"><span>الباسورد الجديد</span><input class="i ltr" type="password" id="np" autocomplete="new-password"></label>' +
      '<div class="err" id="perr"></div><div><button class="btn primary" id="cp">تغيير</button></div></div>';
    $('#cp').onclick = function () {
      var b = this; b.disabled = true; $('#perr').textContent = '';
      api('changePassword', { oldPassword: $('#op').value, newPassword: $('#np').value }).then(function () {
        toast('اتغير الباسورد'); $('#op').value = ''; $('#np').value = ''; b.disabled = false;
      }).catch(function (e) { $('#perr').textContent = e.message; b.disabled = false; });
    };
  }

  window.addEventListener('afterprint', function () { $('#print-root').innerHTML = ''; });
  document.addEventListener('DOMContentLoaded', boot);
})();
