/* Qudra printable forms: backgrounds are the original designs, values are laid over them.
   All coordinates are in PDF points (x0, top, x1, bottom), taken from the original PDF form fields. */
(function () {
  'use strict';

  function receiptItems(dy) {
    var y = function (r) { return [r[0], r[1] + dy, r[2], r[3] + dy]; };
    var items = [
      { k: 'number', r: y([311.2, 71.5, 495.8, 90.5]), dir: 'ltr' },
      { k: 'date', r: y([36, 71.5, 248.2, 90.5]), fmt: 'date' },
      { k: 'name', r: y([311.2, 110.5, 492, 129.5]) },
      { k: 'phone', r: y([36, 110.5, 221.2, 129.5]), dir: 'ltr' },
      { k: 'for', r: y([36, 139, 500.2, 158]) },
      { k: 'method', eq: 'cash', check: true, r: y([448.6, 171.1, 461.1, 183.6]) },
      { k: 'method', eq: 'card', check: true, r: y([393.1, 171.1, 405.6, 183.6]) },
      { k: 'method', eq: 'transfer', check: true, r: y([314.4, 171.1, 326.9, 183.6]) },
      { k: 'method', eq: 'wallet', check: true, r: y([177.1, 171.1, 189.6, 183.6]) },
      { k: 'total', r: y([423.8, 285.2, 507, 304.2]), fmt: 'money', align: 'center', size: 12, bold: true },
      { k: 'paid', r: y([246.8, 285.2, 327, 304.2]), fmt: 'money', align: 'center', size: 12, bold: true },
      { k: 'remaining', r: y([69.8, 285.2, 146.2, 304.2]), fmt: 'money', align: 'center', size: 12, bold: true },
      { k: 'words', r: y([36, 318.2, 452.2, 337.2]), size: 9.5 },
      { k: 'receivedBy', r: y([311.2, 371.5, 460.5, 390.5]) }
    ];
    // amount / currency / rate / EGP equivalent — 3 lines
    [[215.1, 230.4], [236.9, 252.1], [258.6, 273.9]].forEach(function (t, i) {
      var p = 'lines.' + i + '.';
      items.push(
        { k: p + 'amountText', r: y([400.6, t[0], 534.6, t[1]]), align: 'center', size: 10, dir: 'ltr' },
        { k: p + 'curText', r: y([290.9, t[0], 390.9, t[1]]), align: 'center', size: 10, dir: 'ltr' },
        { k: p + 'rateText', r: y([183.1, t[0], 281.1, t[1]]), align: 'center', size: 10, dir: 'ltr' },
        { k: p + 'eqText', r: y([38.4, t[0], 172.4, t[1]]), align: 'center', size: 10, dir: 'ltr', bold: true }
      );
    });
    return items;
  }

  var deliveryRows = [];
  for (var i = 0; i < 6; i++) {
    var t = 321.8 + 22 * i;
    deliveryRows.push({ k: 'rows.' + i + '.brand', r: [230.4, t, 445, t + 16], size: 9.5 });
    deliveryRows.push({ k: 'rows.' + i + '.serial', r: [30.4, t, 226.4, t + 16], size: 9.5, dir: 'ltr', align: 'right' });
  }

  // Prosthesis specification (English form, filled by the specification role)
  var SPEC_COMPONENTS = ['socket', 'liner', 'suspension', 'knee', 'foot', 'pylon', 'adapters1', 'adapters2', 'rotator', 'cover', 'other1', 'other2'];
  var specItems = (function () {
    var L = function (k, r, o) { return Object.assign({ k: k, r: r, align: 'left', dir: 'auto', size: 9.5 }, o || {}); };
    var C = function (k, eq, r) { return { k: k, eq: eq, check: true, r: r }; };
    var it = [
      L('clientName', [111, 61, 295.5, 74.5], { size: 10.5 }), L('fileNo', [372, 61, 431.7, 74.5], { size: 10.5, dir: 'ltr' }),
      L('date', [492, 61, 567.5, 74.5], { size: 10.5, fmt: 'date' }),
      L('signName', [27.5, 785.5, 367.1, 798.3], { size: 10.5 }), L('signDate', [399, 785.5, 567.5, 798.3], { size: 10.5, fmt: 'date' })
    ];
    var ys = [118.0, 170.5, 223.0, 275.5, 328.0, 380.5, 433.0, 485.5, 538.0, 590.5, 643.0, 695.5, 748.0];
    var cols = { brand: [143.2, 339.5], code: [343.6, 399.7], size: [403.4, 444.9], qty: [448.2, 476.1], notes: [479.7, 566.4] };
    SPEC_COMPONENTS.forEach(function (c, i) {
      Object.keys(cols).forEach(function (k) {
        it.push(L('comp.' + c + '.' + k, [cols[k][0], ys[i] + 1.5, cols[k][1], ys[i + 1] - 1.5], { wrap: true, size: k === 'brand' || k === 'notes' ? 9 : 9.5, align: k === 'qty' || k === 'size' ? 'center' : 'left' }));
      });
    });
    return it;
  })();

  // Price quotation: page 1 = the specification table + beneficiary & total, page 2 = editable terms
  var quoteHead = function (k, r, o) { return Object.assign({ k: k, r: r, align: 'left', dir: 'auto', size: 10.5 }, o || {}); };
  var quoteP1 = specItems.concat([
    quoteHead('number', [142, 16.5, 330, 28.5], { dir: 'ltr', color: '#7fe6dc', size: 10, bold: true }),
    quoteHead('beneficiary', [130, 757.5, 356, 769.8], { size: 10.5, bold: true }),
    quoteHead('totalText', [438, 757.5, 568.5, 769.8], { size: 10.5, bold: true, dir: 'rtl', align: 'left' })
  ]);
  var quoteP2 = [
    quoteHead('clientName', [111, 61, 295.5, 74.5]), quoteHead('fileNo', [372, 61, 431.7, 74.5], { dir: 'ltr' }),
    quoteHead('date', [492, 61, 567.5, 74.5], { fmt: 'date' }),
    quoteHead('number', [222, 16.5, 400, 28.5], { dir: 'ltr', color: '#7fe6dc', size: 10, bold: true }),
    { k: 'terms', r: [38, 128, 558, 782], block: true, size: 11 }
  ];

  var FORMS = {
    report: {
      title: 'تقرير (Report)',
      short: 'تقرير',
      paper: { w: 210, h: 297 },
      pages: [{ bg: 'assets/report.png', w: 595.5, h: 842.25, items: [{ report: true, r: [46, 96, 562, 734] }] }]
    },
    quote: {
      title: 'عرض سعر',
      short: 'عرض سعر',
      paper: { w: 210, h: 297 },
      pages: [{ bg: 'assets/quote-p1.png', w: 595.92, h: 841.92, items: quoteP1 }, { bg: 'assets/quote-p2.png', w: 595.92, h: 841.92, items: quoteP2 }]
    },
    spec: {
      title: 'توصيف الطرف',
      short: 'توصيف',
      paper: { w: 210, h: 297 },
      pages: [{ bg: 'assets/spec-table.png', w: 595.92, h: 841.92, items: specItems }]
    },
    delivery: {
      title: 'نموذج استلام نهائي',
      short: 'استلام نهائي',
      paper: { w: 210, h: 297 },
      pages: [{
        bg: 'assets/delivery.png', w: 595.304, h: 841.89,
        items: [
          { k: 'number', r: [309.7, 105.4, 480, 122.4], dir: 'ltr' },
          { k: 'date', r: [30.4, 105.4, 200.7, 122.4], fmt: 'date' },
          { k: 'name', r: [309.7, 173.8, 480, 190.8] },
          { k: 'phone', r: [30.4, 173.8, 200.7, 190.8], dir: 'ltr' },
          { k: 'nationalId', r: [309.7, 204.2, 465, 221.2], dir: 'ltr' },
          { k: 'guardian', r: [30.4, 204.2, 185.7, 221.2] },
          { k: 'type.above', check: true, r: [470.3, 269.6, 483.1, 283.5] },
          { k: 'type.below', check: true, r: [385.3, 269.6, 398.1, 283.5] },
          { k: 'type.upper', check: true, r: [300.3, 269.6, 313.1, 283.5] },
          { k: 'type.other', check: true, r: [215.2, 269.6, 228.0, 283.5] },
          { k: 'typeOther', r: [30.4, 268.6, 176, 284.5], size: 9.5 },
          { k: 'warranty', r: [309.7, 463.0, 465, 480.0] },
          { k: 'warrantyCardNo', r: [30.4, 463.0, 185.7, 480.0], dir: 'ltr' },
          { k: 'done.fit', check: true, r: [555.2, 525.2, 568.0, 539.1] },
          { k: 'done.train', check: true, r: [285.9, 525.2, 298.7, 539.1] },
          { k: 'done.care', check: true, r: [555.2, 544.3, 568.0, 558.3] },
          { k: 'done.card', check: true, r: [285.9, 544.3, 298.7, 558.3] },
          { k: 'followUp', r: [30.4, 572.7, 465, 589.7], fmt: 'date' },
          { k: 'specialist', r: [212.5, 716, 381.7, 734], align: 'center' }
        ].concat(deliveryRows)
      }]
    },

    warranty: {
      title: 'كارت ضمان',
      short: 'كارت ضمان',
      paper: { w: 210, h: 148 },
      pages: [
        {
          bg: 'assets/warranty-front.png', w: 595.92, h: 419.04,
          items: [
            { k: 'name', r: [54.5, 134.8, 541, 152.8], size: 12, bold: true },
            { k: 'type', r: [312.5, 182.8, 541, 200.8] },
            { k: 'serialOut', r: [54.5, 182.8, 283, 200.8], dir: 'ltr', align: 'right' },
            { k: 'serialNote', r: [54.5, 182.8, 283, 200.8], size: 9.5 },
            { k: 'serialList', list: true, r: [54.5, 300.5, 541, 333] },
            { k: 'fittingDate', r: [312.5, 230.8, 541, 248.8], fmt: 'date' },
            { k: 'periodText', r: [54.5, 230.8, 283, 248.8] },
            { k: 'validUntil', r: [312.5, 278.8, 541, 296.8], fmt: 'date', bold: true },
            { k: 'number', r: [54.5, 278.8, 283, 296.8], dir: 'ltr', align: 'right' }
          ]
        },
        { bg: 'assets/warranty-back3.png', w: 595.92, h: 419.04, items: [] }
      ]
    },

    receipt: {
      title: 'إيصال دفع',
      short: 'إيصال دفع',
      paper: { w: 210, h: 297 },
      pages: [{ bg: 'assets/receipt2.png', w: 595.92, h: 841.92, items: receiptItems(0).concat(receiptItems(437.2)) }]
    }
  };

  /* ---------- helpers ---------- */

  function get(obj, path) {
    return path.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj);
  }

  function fmtDate(v) {
    if (!v) return '';
    var m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + '/' + m[2] + '/' + m[1] : String(v);
  }

  function fmtMoney(v) {
    if (v === '' || v == null || isNaN(Number(v))) return '';
    return Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
  }

  function addMonths(iso, months) {
    if (!iso || !months) return '';
    var d = new Date(iso + 'T00:00:00');
    if (isNaN(d)) return '';
    var day = d.getDate();
    d.setMonth(d.getMonth() + Number(months));
    if (d.getDate() !== day) d.setDate(0);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function periodText(months) {
    var m = Number(months);
    if (!m) return '';
    if (m % 12 === 0) {
      var y = m / 12;
      return y === 1 ? 'سنة' : y === 2 ? 'سنتين' : y + ' سنين';
    }
    return m === 1 ? 'شهر' : m === 2 ? 'شهرين' : m <= 10 ? m + ' شهور' : m + ' شهر';
  }

  /* ---------- Arabic amount in words ---------- */

  var ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة',
    'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  var TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  var HUNDREDS = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

  function below1000(n) {
    var parts = [];
    var h = Math.floor(n / 100), r = n % 100;
    if (h) parts.push(HUNDREDS[h]);
    if (r) {
      if (r < 20) parts.push(ONES[r]);
      else {
        var u = r % 10, t = Math.floor(r / 10);
        parts.push(u ? ONES[u] + ' و' + TENS[t] : TENS[t]);
      }
    }
    return parts.join(' و');
  }

  function scaled(n, one, two, plural) {
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return below1000(n) + ' ' + plural;
    return below1000(n) + ' ' + one;
  }

  function numberToArabicWords(num) {
    num = Math.floor(Math.abs(Number(num) || 0));
    if (!num) return 'صفر';
    var parts = [];
    var millions = Math.floor(num / 1e6), thousands = Math.floor((num % 1e6) / 1000), rest = num % 1000;
    if (millions) parts.push(scaled(millions, 'مليون', 'مليونان', 'ملايين'));
    if (thousands) parts.push(scaled(thousands, 'ألف', 'ألفان', 'آلاف'));
    if (rest) parts.push(below1000(rest));
    return parts.join(' و');
  }

  function amountInWords(v) {
    var n = Number(v);
    if (!n || n <= 0) return '';
    var pounds = Math.floor(n), piasters = Math.round((n - pounds) * 100);
    var s = 'فقط ' + numberToArabicWords(pounds) + ' جنيه مصري';
    if (piasters) s += ' و' + numberToArabicWords(piasters) + ' قرش';
    return s + ' لا غير';
  }

  /* ---------- rendering ---------- */

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // s = CSS px per PDF point (4/3 for real size)
  // The «Report» letter: the 5 headings with the bullet points under each, flowing down the page
  var REPORT_SECTIONS = [
    ['findings', 'بعد فحص الحالة تبين الآتي:'],
    ['static', 'ملاحظات التحليل الثابت (Static Observations):'],
    ['gait', 'تحليل المشي الديناميكي (Dynamic Gait Analysis):'],
    ['plan', 'الخطة العلاجية والتوصيات (Treatment Plan & Recommendations):'],
    ['insole', 'وبناءً على ذلك: قمنا بعمل فرش طبي متخصص (Custom insole):']
  ];
  function reportBox(box, v, s) {
    v = v || {};
    var sec = v.sections || {};
    box.className = 'fval freport';
    box.style.display = 'block'; box.style.direction = 'rtl'; box.style.textAlign = 'right'; box.style.overflow = 'hidden';
    box.style.whiteSpace = 'normal'; box.style.lineHeight = '1.55'; box.style.color = '#111'; box.style.fontWeight = '400'; box.style.alignItems = 'initial';
    box.dataset.base = String(11 * s);
    box.style.fontSize = (11 * s) + 'px';
    function line(txt, css) { var d = el('div', null, txt); d.style.cssText = css || ''; box.appendChild(d); return d; }
    if (v.date) { var dt = line('التاريخ: ' + fmtDate(v.date), 'text-align:left;font-size:.85em;color:#444'); dt.dir = 'rtl'; }
    line('إفادة', 'text-align:center;font-size:1.55em;font-weight:600;margin:.1em 0 .35em');
    line('إلى من يهمه الأمر', 'font-size:1.2em');
    line('تحية طيبة وبعد.....', 'text-align:center;font-size:1.3em;margin:.15em 0');
    line('إيماءً إلى طلبكم تقرير لحالة الأستاذ/ ' + (v.name || ''), 'font-size:1.25em;font-weight:600;margin-bottom:.6em');
    REPORT_SECTIONS.forEach(function (x) {
      var pts = (sec[x[0]] || []).map(function (t) { return String(t || '').trim(); }).filter(Boolean);
      line(x[1], 'font-weight:700;font-size:1.12em;margin-top:.7em');
      if (!pts.length) { line('', 'height:.6em'); return; }
      var ul = el('div', 'fr-ul'); ul.style.cssText = 'margin:.2em 0 0;padding:0 .6em 0 0;';
      pts.forEach(function (t) { // a real black dot (list bullets don't survive the PDF snapshot)
        var li = el('div', 'fr-li'); li.style.cssText = 'display:flex;gap:.55em;align-items:flex-start;margin:.12em 0;';
        var dot = el('span', null, '●'); dot.style.cssText = 'font-size:.55em;line-height:2.8;flex:none;color:#000;';
        var tx = el('span', null, t); tx.style.cssText = 'white-space:pre-wrap;flex:1;';
        li.appendChild(dot); li.appendChild(tx); ul.appendChild(li);
      });
      box.appendChild(ul);
    });
    fitLater(box);
  }
  // shrink the letter's text until it fits the page (measured once it is on screen)
  function fitBox(box) {
    var base = Number(box.dataset.base) || 11, k = 1, m = box;
    if (!box.clientHeight) { // not laid out (e.g. the hidden print area): measure a copy off screen
      var hold = el('div'); hold.style.cssText = 'position:fixed;left:-30000px;top:0;direction:rtl;font-family:inherit';
      var page = el('div', 'fpage'); page.style.cssText = 'position:relative;width:' + box.style.width + ';height:' + box.style.height;
      m = box.cloneNode(true); m.style.left = '0'; m.style.top = '0';
      page.appendChild(m); hold.appendChild(page); document.body.appendChild(hold);
    }
    m.style.fontSize = base + 'px';
    while (m.scrollHeight > m.clientHeight + 1 && k > 0.55) { k -= 0.04; m.style.fontSize = (base * k) + 'px'; }
    if (m !== box) { m.parentNode.parentNode.remove(); box.style.fontSize = (base * k) + 'px'; }
    box.dataset.fit = k < 0.56 ? 'over' : String(k);
  }
  function fitAll(root) { Array.prototype.forEach.call(root.querySelectorAll('.freport'), fitBox); }
  function fitLater(box) {
    var n = 0;
    (function go() { if (box.isConnected) fitBox(box); else if (n++ < 40) setTimeout(go, 25); })();
  }

  function renderPage(page, values, s) {
    var root = el('div', 'fpage');
    root.style.width = (page.w * s) + 'px';
    root.style.height = (page.h * s) + 'px';
    var img = el('img', 'fpage-bg');
    img.src = page.bg;
    img.alt = '';
    root.appendChild(img);

    page.items.forEach(function (it) {
      var v = it.report ? values : get(values, it.k);
      var box = el('div', 'fval');
      box.style.left = (it.r[0] * s) + 'px';
      box.style.top = (it.r[1] * s) + 'px';
      box.style.width = ((it.r[2] - it.r[0]) * s) + 'px';
      box.style.height = ((it.r[3] - it.r[1]) * s) + 'px';
      if (it.report) { reportBox(box, v, s); root.appendChild(box); return; }
      if (it.list) { // several parts, each with its serial: a small grid in the card's free space
        if (!v || !v.length) return;
        var cols = v.length > 6 ? 3 : 2, rows = Math.ceil(v.length / cols);
        box.className = 'fval flist';
        box.style.display = 'grid';
        box.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
        box.style.gridAutoFlow = 'column';
        box.style.gridTemplateRows = 'repeat(' + rows + ', auto)';
        box.style.alignContent = 'center';
        box.style.columnGap = ((cols === 2 ? 29.5 : 14) * s) + 'px';
        box.style.rowGap = (1.5 * s) + 'px';
        box.style.fontSize = ((rows > 3 ? 7 : 8.5) * s) + 'px';
        box.style.lineHeight = '1.25';
        v.forEach(function (x, i) {
          var cell = el('div', 'flist-i');
          cell.style.whiteSpace = 'nowrap'; cell.style.overflow = 'hidden'; cell.style.textOverflow = 'ellipsis';
          var b = el('b', null, (x.part || ('قطعة ' + (i + 1))) + ': ');
          b.style.fontWeight = '600';
          var sn = el('span', null, x.serial || '—'); sn.dir = 'ltr'; sn.style.display = 'inline';
          cell.appendChild(b); cell.appendChild(sn); box.appendChild(cell);
        });
        root.appendChild(box);
        return;
      }
      if (it.check) {
        var on = it.eq !== undefined ? v === it.eq : !!v;
        if (!on) return;
        box.className = 'fval fcheck';
        box.style.fontSize = ((it.r[3] - it.r[1]) * 1.05 * s) + 'px';
        box.textContent = '✓';
      } else {
        if (it.fmt === 'date') v = fmtDate(v);
        else if (it.fmt === 'money') v = fmtMoney(v);
        if (v == null || v === '') return;
        box.style.fontSize = ((it.size || 10.5) * s) + 'px';
        if (it.bold) box.style.fontWeight = '600';
        if (it.color) box.style.color = it.color;
        if (it.block) { // a long text that keeps its lines (quotation terms)
          box.style.display = 'block'; box.style.whiteSpace = 'pre-wrap'; box.style.direction = 'rtl'; box.style.textAlign = 'right';
          box.style.lineHeight = '1.9'; box.style.overflow = 'hidden'; box.style.padding = (4 * s) + 'px ' + (6 * s) + 'px';
          box.textContent = String(v); root.appendChild(box); return;
        }
        if (it.wrap) { box.style.whiteSpace = 'normal'; box.style.alignItems = 'center'; box.style.lineHeight = '1.25'; }
        box.style.justifyContent = it.align === 'center' ? 'center' : it.align === 'left' ? 'flex-end' : 'flex-start';
        var span = el('span', null, String(v));
        if (it.dir) span.dir = it.dir;
        box.appendChild(span);
      }
      root.appendChild(box);
    });
    return root;
  }

  window.QudraForms = {
    FORMS: FORMS,
    renderPage: renderPage,
    fitBox: fitBox,
    fitAll: fitAll,
    REPORT_SECTIONS: REPORT_SECTIONS,
    fmtDate: fmtDate,
    fmtMoney: fmtMoney,
    SPEC_COMPONENTS: SPEC_COMPONENTS,
    addMonths: addMonths,
    periodText: periodText,
    amountInWords: amountInWords,
    numberToArabicWords: numberToArabicWords
  };
})();
