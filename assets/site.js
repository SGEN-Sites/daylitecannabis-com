/* Daylite Cannabis - site.js. No dependencies. Age gate, live open/closed status and hours arcs (Mount Laurel time),
   header mega menus and drawer, sticky pickup bar, the First Light hero (phase, parallax, sun), card tilt, scroll
   reveals, the scroll-linked scenes and the Inside-the-shop look-around viewer. Everything degrades to a still,
   readable page. */
(function () {
  'use strict';
  var D = document, H = D.documentElement, W = window;
  W.DL = { v: 1 };
  var RM = W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE = W.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var HOURS = [[10, 20], [8, 21], [8, 21], [8, 21], [8, 21], [8, 21], [8, 21]]; // Sun..Sat, 24h, America/New_York
  var $ = function (s, c) { return (c || D).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || D).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var store = {
    get: function (s, k) { try { return W[s].getItem(k); } catch (e) { return null; } },
    set: function (s, k, v) { try { W[s].setItem(k, v); } catch (e) { /* private mode */ } }
  };

  /* ---------------------------------------------------------------- time in Mount Laurel */
  function ny() {
    var o = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false })
      .formatToParts(new Date()).forEach(function (p) { o[p.type] = p.value; });
    return { d: { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[o.weekday], m: (+o.hour % 24) * 60 + +o.minute };
  }
  function fmt(h) { var hh = Math.floor(h), mm = Math.round((h - hh) * 60); return (hh % 12 || 12) + (mm ? ':' + (mm < 10 ? '0' : '') + mm : '') + (hh < 12 || hh === 24 ? ' AM' : ' PM'); }
  function status() {
    var n = ny(), oc = HOURS[n.d], o = oc[0] * 60, c = oc[1] * 60, open = n.m >= o && n.m < c, txt, short;
    if (open) {
      txt = (c - n.m <= 60 ? 'Closing soon · ' : 'Open now · Closes ') + fmt(oc[1]);
      short = 'Open til ' + fmt(oc[1]);
    } else if (n.m < o) {
      txt = 'Closed · Opens today at ' + fmt(oc[0]);
      short = 'Opens ' + fmt(oc[0]);
    } else {
      var nd = (n.d + 1) % 7;
      txt = 'Closed · Opens ' + (nd === 0 ? 'Sunday' : 'tomorrow') + ' at ' + fmt(HOURS[nd][0]);
      short = 'Opens ' + fmt(HOURS[nd][0]);
    }
    return { open: open, txt: txt, short: short, d: n.d, m: n.m, o: o, c: c };
  }
  function paintStatus() {
    var s = status();
    $$('[data-status-text]').forEach(function (el) { el.textContent = s.txt; });
    $$('[data-status-short]').forEach(function (el) { el.textContent = s.short; });
    $$('[data-status], [data-pickbar], [data-arc]').forEach(function (el) { el.setAttribute('data-open', s.open ? 'true' : 'false'); });
    $$('[data-hours-table] tr').forEach(function (tr) { tr.classList.toggle('is-today', +tr.getAttribute('data-day') === s.d); });
    $$('[data-arc]').forEach(function (a) { paintArc(a, s); });
    return s;
  }

  /* ---------------------------------------------------------------- hours arcs: sun on today's path, cursor reads the time */
  var CX = 160, CY = 160, R = 140;
  function arcPoint(p) { var t = Math.PI - p * Math.PI; return { x: CX + R * Math.cos(t), y: CY - R * Math.sin(t) }; }
  function paintArc(a, s) {
    var p = clamp((s.m - s.o) / (s.c - s.o), 0, 1);
    var pt = arcPoint(p);
    var sun = $('[data-arc-sun]', a), done = $('[data-arc-done]', a);
    if (sun) sun.setAttribute('transform', 'translate(' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1) + ')');
    if (done) done.style.setProperty('--arc-off', (1 - p).toFixed(4));
    var op = $('[data-arc-open]', a), cl = $('[data-arc-close]', a);
    if (op) op.textContent = fmt(s.o / 60);
    if (cl) cl.textContent = fmt(s.c / 60);
    a._s = s;
  }
  function bindArc(a) {
    var svg = $('svg', a), cur = $('[data-arc-cursor]', a), tip = $('[data-arc-tip]', a);
    if (!svg || !cur) return;
    function move(e) {
      var r = svg.getBoundingClientRect(), sx = 320 / r.width;
      var x = (e.clientX - r.left) * sx - CX, y = CY - (e.clientY - r.top) * sx;
      var ang = Math.atan2(Math.max(y, 0), x), p = clamp(1 - ang / Math.PI, 0, 1), pt = arcPoint(p);
      cur.setAttribute('transform', 'translate(' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1) + ')');
      var s = a._s || status(), t = (s.o + p * (s.c - s.o)) / 60;
      if (tip) { tip.textContent = fmt(Math.round(t * 4) / 4); tip.style.left = (pt.x / sx) + 'px'; tip.style.top = (pt.y / sx) + 'px'; }
      a.classList.add('is-tracking');
    }
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerleave', function () { a.classList.remove('is-tracking'); });
  }

  /* ---------------------------------------------------------------- age gate */
  function gate() {
    var g = $('[data-gate]');
    if (!g) return;
    var ok = store.get('localStorage', 'dl-age21');
    function close() {
      g.classList.remove('is-open'); g.hidden = true; H.classList.remove('gate-pending');
      D.removeEventListener('keydown', trap, true);
      var m = $('#main'); if (m) m.focus({ preventScroll: true });
      evalBar();
    }
    function step(name) {
      $$('[data-gate-step]', g).forEach(function (s) { s.hidden = s.getAttribute('data-gate-step') !== name; });
      var t = $('[data-gate-step="' + name + '"] .gate__title', g); if (t) t.focus();
    }
    function trap(e) {
      if (e.key !== 'Tab') return;
      var f = $$('a[href], button:not([hidden])', g).filter(function (x) { return x.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && D.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && D.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    if (ok) { g.hidden = true; H.classList.remove('gate-pending'); return; }
    g.hidden = false; g.classList.add('is-open'); H.classList.add('gate-pending');
    D.addEventListener('keydown', trap, true);
    var yes = $('[data-gate-yes]', g); if (yes) setTimeout(function () { yes.focus(); }, 60);
    g.addEventListener('click', function (e) {
      var t = e.target.closest('button, a');
      if (!t) return;
      if (t.hasAttribute('data-gate-yes')) { store.set('localStorage', 'dl-age21', String(Date.now())); step('route'); }
      else if (t.hasAttribute('data-gate-no')) { step('no'); }
      else if (t.hasAttribute('data-gate-close')) { close(); }
      else if (t.tagName === 'A') { store.set('localStorage', 'dl-age21', String(Date.now())); }
    });
  }
  function gateOpen() { var g = $('[data-gate]'); return !!(g && !g.hidden); }

  /* ---------------------------------------------------------------- header: mega menus + drawer */
  function header() {
    var items = $$('.has-mega');
    function shut(except) { items.forEach(function (li) { if (li !== except) { li.classList.remove('is-open'); $('.nav__btn', li).setAttribute('aria-expanded', 'false'); } }); }
    items.forEach(function (li) {
      var b = $('.nav__btn', li), tIn, tOut;
      function open() { shut(li); li.classList.add('is-open'); b.setAttribute('aria-expanded', 'true'); }
      b.addEventListener('click', function () { if (li.classList.contains('is-open')) shut(); else open(); });
      if (FINE) {
        li.addEventListener('mouseenter', function () { clearTimeout(tOut); tIn = setTimeout(open, 90); });
        li.addEventListener('mouseleave', function () { clearTimeout(tIn); tOut = setTimeout(function () { li.classList.remove('is-open'); b.setAttribute('aria-expanded', 'false'); }, 220); });
      }
      li.addEventListener('focusout', function (e) { if (!li.contains(e.relatedTarget)) { li.classList.remove('is-open'); b.setAttribute('aria-expanded', 'false'); } });
    });
    D.addEventListener('click', function (e) { if (!e.target.closest('.has-mega')) shut(); });
    D.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var o = $('.has-mega.is-open'); shut(); if (o) $('.nav__btn', o).focus(); closeDrawer(); hideWeek(); } });

    var dr = $('[data-drawer]'), opener = $('[data-drawer-open]');
    function openDrawer() {
      if (!dr) return;
      dr.hidden = false; requestAnimationFrame(function () { dr.classList.add('is-open'); });
      opener.setAttribute('aria-expanded', 'true'); D.body.style.overflow = 'hidden';
      var x = $('[data-drawer-close]', dr); if (x) x.focus();
      evalBar();
    }
    function closeDrawer() {
      if (!dr || dr.hidden) return;
      dr.classList.remove('is-open'); opener.setAttribute('aria-expanded', 'false'); D.body.style.overflow = '';
      setTimeout(function () { dr.hidden = true; evalBar(); }, 320); opener.focus();
    }
    W.DL.closeDrawer = closeDrawer;
    if (opener) opener.addEventListener('click', openDrawer);
    if (dr) {
      dr.addEventListener('click', function (e) { if (e.target === dr || e.target.closest('[data-drawer-close]')) closeDrawer(); });
      dr.addEventListener('keydown', function (e) {
        if (e.key !== 'Tab') return;
        var f = $$('a[href], button', dr), first = f[0], last = f[f.length - 1];
        if (e.shiftKey && D.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && D.activeElement === last) { e.preventDefault(); first.focus(); }
      });
    }
  }
  function closeDrawer() { if (W.DL.closeDrawer) W.DL.closeDrawer(); }
  function drawerOpen() { var d = $('[data-drawer]'); return !!(d && !d.hidden); }

  /* ---------------------------------------------------------------- sticky pickup bar */
  var bar, footerIn = false, typing = false;
  function hideWeek() { var w = $('#pickbar-week'), b = $('[data-hours-pop]'); if (w && !w.hidden) { w.hidden = true; if (b) b.setAttribute('aria-expanded', 'false'); } }
  function evalBar() {
    if (!bar) return;
    var off = store.get('sessionStorage', 'dl-bar-off') === '1';
    var on = !off && W.scrollY > W.innerHeight * 0.72 && !footerIn && !typing && !drawerOpen() && !gateOpen();
    bar.classList.toggle('is-on', on);
    bar.setAttribute('aria-hidden', on ? 'false' : 'true');
    $$('a, button', bar).forEach(function (el) { el.tabIndex = on ? 0 : -1; });
    if (!on) hideWeek();
  }
  function pickbar() {
    bar = $('[data-pickbar]');
    if (!bar) return;
    bar.hidden = false;
    var x = $('[data-pickbar-x]', bar), pop = $('[data-hours-pop]', bar), week = $('#pickbar-week');
    if (x) x.addEventListener('click', function () { store.set('sessionStorage', 'dl-bar-off', '1'); evalBar(); });
    if (pop && week) pop.addEventListener('click', function (e) { e.stopPropagation(); week.hidden = !week.hidden; pop.setAttribute('aria-expanded', week.hidden ? 'false' : 'true'); });
    D.addEventListener('click', function (e) { if (!e.target.closest('#pickbar-week')) hideWeek(); });
    var f = $('.ftr');
    if (f && 'IntersectionObserver' in W) new IntersectionObserver(function (en) { footerIn = en[0].isIntersecting; evalBar(); }, { rootMargin: '0px 0px -30% 0px' }).observe(f);
    D.addEventListener('focusin', function (e) { if (e.target.matches('input, textarea, select')) { typing = true; evalBar(); } });
    D.addEventListener('focusout', function (e) { if (e.target.matches('input, textarea, select')) { typing = false; evalBar(); } });
    W.addEventListener('scroll', evalBar, { passive: true });
    W.addEventListener('resize', evalBar);
    evalBar();
  }

  /* ---------------------------------------------------------------- the First Light hero */
  function phaseNow() {
    var o = {};
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hour12: false })
      .formatToParts(new Date()).forEach(function (p) { o[p.type] = p.value; });
    var d = new Date(+o.year, +o.month - 1, +o.day), m = (+o.hour % 24) * 60 + +o.minute;
    var rd = Math.PI / 180, lat = 39.934, lng = -74.89, n = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5), g = 2 * Math.PI / 365 * (n - 1);
    var eq = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
    var dc = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g);
    var ha = Math.acos(Math.cos(90.833 * rd) / (Math.cos(lat * rd) * Math.cos(dc)) - Math.tan(lat * rd) * Math.tan(dc)) / rd;
    var tz = new Date().toLocaleString('en-US', { timeZone: 'America/New_York', timeZoneName: 'short' }).indexOf('EDT') > 0 ? -240 : -300;
    var rise = 720 - 4 * (lng + ha) - eq + tz, set = 720 - 4 * (lng - ha) - eq + tz;
    return m < rise - 40 || m > set + 35 ? 'night' : m < Math.max(rise + 90, 510) ? 'dawn' : m < set - 80 ? 'day' : 'dusk';
  }
  function hero() {
    var h = $('[data-hero]');
    if (!h) return;
    var stacked = W.matchMedia('(max-width: 47.5rem)'); // the CSS breakpoint where the hero stacks
    setInterval(function () { var p = phaseNow(); if (H.getAttribute('data-phase') !== p) H.setAttribute('data-phase', p); }, 60000);
    setTimeout(function () { store.set('sessionStorage', 'dl-sun', '1'); }, 3200);
    var clouds = $$('.cloud[hidden]', h);
    function wakeClouds() { // shown after the page has loaded; each fades in once its file arrives
      clouds.forEach(function (c) {
        function inn() { c.classList.remove('is-wait'); }
        if (c.complete && c.naturalWidth) inn(); else c.addEventListener('load', inn, { once: true });
        c.hidden = false;
      });
    }
    if (clouds.length) { if (D.readyState === 'complete') setTimeout(wakeClouds, 150); else W.addEventListener('load', function () { setTimeout(wakeClouds, 150); }, { once: true }); }
    if (RM) return;
    var inView = true, mx = 0, my = 0, tx = 0, ty = 0, raf = 0;
    if ('IntersectionObserver' in W) new IntersectionObserver(function (en) { inView = en[0].isIntersecting; }).observe(h);
    function frame() {
      raf = 0;
      if (!inView) return;
      tx += (mx - tx) * 0.08; ty += (my - ty) * 0.08;
      h.style.setProperty('--sy', Math.min(W.scrollY, 1400).toFixed(1));
      h.style.setProperty('--mx', tx.toFixed(4)); h.style.setProperty('--my', ty.toFixed(4));
      var copy = $('[data-hero-copy]', h);
      if (copy && !stacked.matches) { var k = clamp(W.scrollY / (h.offsetHeight * 0.8), 0, 1); copy.style.transform = 'translate3d(0,' + (k * -40).toFixed(1) + 'px,0)'; copy.style.opacity = (1 - k * 0.9).toFixed(3); }
      if (Math.abs(mx - tx) > 0.001 || Math.abs(my - ty) > 0.001) raf = requestAnimationFrame(frame);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(frame); }
    W.addEventListener('scroll', kick, { passive: true });
    if (FINE) h.addEventListener('pointermove', function (e) { var r = h.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - 0.5; my = (e.clientY - r.top) / r.height - 0.5; kick(); });
    kick();
  }

  /* ---------------------------------------------------------------- scroll scenes: sunrise, mural pan, parallax photos, story sun */
  function scenes() {
    var sun = $('[data-sunrise]'), mural = $('[data-mural]'), story = $('[data-story]');
    var par = $$('[data-speed]'), tiers = sun ? $$('.tier', sun) : [];
    if (!sun && !mural && !par.length && !story) return;
    var ticking = false;
    function prog(el) { var r = el.getBoundingClientRect(), vh = W.innerHeight; return clamp((vh - r.top) / (vh + r.height), 0, 1); }
    function run() {
      ticking = false;
      if (sun) {
        var p = clamp((prog(sun) - 0.12) / 0.55, 0, 1);
        sun.style.setProperty('--rise-p', p.toFixed(3));
        tiers.forEach(function (t, i) { t.classList.toggle('is-lit', p > 0.3 + i * 0.25); });
      }
      if (RM) return;
      if (mural) {
        var tr = $('.mural__track', mural), p2 = prog(mural), max = tr.offsetWidth - mural.offsetWidth;
        if (max > 0) tr.style.setProperty('--pan', (-p2 * max).toFixed(1) + 'px');
      }
      par.forEach(function (el) { var r = el.getBoundingClientRect(), c = r.top + r.height / 2 - W.innerHeight / 2; el.style.setProperty('--py', (c * (+el.getAttribute('data-speed') || 0)).toFixed(1) + 'px'); });
      if (story) { var open = $('.story__open', story); if (open) story.style.setProperty('--story-p', clamp(-open.getBoundingClientRect().top / (open.offsetHeight * 0.6) + 0.35, 0, 1).toFixed(3)); }
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(run); } }
    W.addEventListener('scroll', onScroll, { passive: true });
    W.addEventListener('resize', onScroll);
    run();
  }

  /* ---------------------------------------------------------------- inside the shop: look around (home) */
  // One big viewer. A mouse looks around by moving over it, a finger by dragging sideways; a warm light follows the
  // pointer; scrolling the section into view walks you in (slow zoom). The room lenses open the next room like an iris
  // from the lens that was pressed; the arrow keys move between lenses. Reduced motion: a still photo, instant swaps.
  function look(root) {
    var stage = $('[data-look-stage]', root), views = $$('[data-look-view]', stage), btns = $$('[data-look-go]', root);
    var lbl = $('[data-look-label]', root), num = $('[data-look-num]', root);
    if (!stage || !views.length) return;
    var cur = 0, clear = 0;
    function show(i, ox, oy) {
      if (i === cur) return;
      var prev = views[cur], next = views[i];
      cur = i;
      btns.forEach(function (b, k) { b.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
      views.forEach(function (v, k) { if (k === i) v.removeAttribute('aria-hidden'); else v.setAttribute('aria-hidden', 'true'); });
      lbl.textContent = $('.look__rlbl', btns[i]).textContent; num.textContent = '0' + (i + 1);
      views.forEach(function (v) { if (v !== prev && v !== next) v.classList.remove('is-on', 'is-in'); });
      clearTimeout(clear);
      if (RM) { prev.classList.remove('is-on', 'is-in'); next.classList.add('is-on'); return; }
      next.style.setProperty('--ox', ox.toFixed(1) + '%'); next.style.setProperty('--oy', oy.toFixed(1) + '%');
      prev.classList.remove('is-in'); next.classList.remove('is-in');
      void next.offsetWidth; // restart the iris
      next.classList.add('is-on', 'is-in');
      clear = setTimeout(function () { views.forEach(function (v, k) { if (k !== cur) v.classList.remove('is-on'); }); next.classList.remove('is-in'); }, 1000);
    }
    btns.forEach(function (b, i) {
      b.addEventListener('click', function () {
        var s = stage.getBoundingClientRect(), r = b.getBoundingClientRect();
        show(i, clamp((r.left + r.width / 2 - s.left) / s.width * 100, 0, 100), clamp((r.top + r.height / 2 - s.top) / s.height * 100, 0, 100));
      });
      b.addEventListener('keydown', function (e) {
        var to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
        if (to === null) return;
        e.preventDefault(); to = (to + btns.length) % btns.length; btns[to].focus(); btns[to].click();
      });
    });
    if (RM) return; // still photo, instant room swaps

    var MAX = 6, tx = 0, ty = 0, x = 0, y = 0, gx = 70, gy = 30, tgx = 70, tgy = 30, raf = 0, drag = null;
    function loop() {
      raf = 0;
      x += (tx - x) * 0.09; y += (ty - y) * 0.09; gx += (tgx - gx) * 0.14; gy += (tgy - gy) * 0.14;
      stage.style.setProperty('--px', x.toFixed(2)); stage.style.setProperty('--py', y.toFixed(2));
      stage.style.setProperty('--gx', gx.toFixed(1) + '%'); stage.style.setProperty('--gy', gy.toFixed(1) + '%');
      if (Math.abs(tx - x) > 0.02 || Math.abs(ty - y) > 0.02 || Math.abs(tgx - gx) > 0.1 || Math.abs(tgy - gy) > 0.1) raf = W.requestAnimationFrame(loop);
    }
    function kick() { if (!raf) raf = W.requestAnimationFrame(loop); }
    stage.addEventListener('pointerdown', function (e) {
      stage.classList.add('is-touched');
      if (e.pointerType !== 'mouse') drag = { cx: e.clientX, x: tx };
    });
    stage.addEventListener('pointermove', function (e) {
      var r = stage.getBoundingClientRect(), nx = clamp((e.clientX - r.left) / r.width, 0, 1), ny = clamp((e.clientY - r.top) / r.height, 0, 1);
      tgx = nx * 100; tgy = ny * 100;
      if (e.pointerType === 'mouse') { tx = (0.5 - nx) * 2 * MAX; ty = (0.5 - ny) * 2 * MAX; stage.classList.add('is-touched'); }
      else if (drag) tx = clamp(drag.x + (e.clientX - drag.cx) / r.width * 3 * MAX, -MAX, MAX); // drag right to see more of the left
      kick();
    });
    function endDrag() { drag = null; }
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') { tx = 0; ty = 0; tgx = 70; tgy = 30; kick(); } });
    // scrolling the section into view walks you in: the photo eases from 1.14 to 1.24
    var zt = false;
    function zoom() {
      zt = false;
      var r = root.getBoundingClientRect(), vh = W.innerHeight, p = clamp((vh - r.top) / (vh + r.height), 0, 1);
      stage.style.setProperty('--z', (1.14 + 0.1 * clamp((p - 0.15) / 0.5, 0, 1)).toFixed(3));
    }
    function onScroll() { if (!zt) { zt = true; W.requestAnimationFrame(zoom); } }
    W.addEventListener('scroll', onScroll, { passive: true });
    W.addEventListener('resize', onScroll);
    zoom();
  }

  /* ---------------------------------------------------------------- product-card tilt */
  function tilt() {
    if (!FINE || RM) return;
    $$('[data-tilt]').forEach(function (card) {
      var link = card.firstElementChild;
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        link.style.setProperty('--ry', (x * 14).toFixed(2) + 'deg'); link.style.setProperty('--rx', (-y * 12).toFixed(2) + 'deg');
      });
      card.addEventListener('pointerleave', function () { link.style.setProperty('--ry', '0deg'); link.style.setProperty('--rx', '0deg'); });
    });
  }

  /* ---------------------------------------------------------------- reveals + the tile sun-sweep */
  function reveals() {
    if (!('IntersectionObserver' in W)) return;
    var sel = '.sechead, .tile, .pcard, .step, .callout, .quote, .bcard, .person, .chapter__copy, .chapter__ph, .feature, .ccard, .learn, .disc__row, .storylinks li, .gallery3 figure, .tease__ph, .visit__side, .tkt';
    var els = $$(sel).filter(function (el) { return !el.closest('.hero, .mega, .drawer, .gate, .pickbar'); });
    var groups = new Map();
    els.forEach(function (el) {
      var p = el.parentElement, i = groups.get(p) || 0; groups.set(p, i + 1);
      el.setAttribute('data-rv', ''); el.style.setProperty('--rv-i', Math.min(i, 8));
    });
    H.classList.add('reveal-on');
    var io = new IntersectionObserver(function (en) { en.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    els.forEach(function (el) { io.observe(el); });
    if (RM) return;
    var tio = new IntersectionObserver(function (en) { en.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-swept'); tio.unobserve(e.target); } }); }, { threshold: 0.35 });
    $$('.tiles').forEach(function (t) { tio.observe(t); });
  }

  /* ---------------------------------------------------------------- boot */
  function boot() {
    gate();
    paintStatus();
    setInterval(paintStatus, 30000);
    $$('[data-arc]').forEach(bindArc);
    header();
    pickbar();
    hero();
    scenes();
    $$('[data-look]').forEach(look);
    tilt();
    reveals();
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot); else boot();
})();
