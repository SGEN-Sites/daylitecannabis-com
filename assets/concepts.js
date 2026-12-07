/* concepts.js - the preview-only /concepts/ page (loaded by that page alone, after site.js): the two options for the
   home section "Inside the shop".
   Option 1 "Walk the shop": a strip of rooms you walk along. Touch swipes and trackpads scroll it natively (snap per
   room); a mouse drags it; the arrow keys, Enter and Space step through it; the room buttons jump. The room in front
   comes forward, the others dim and their photos slide past at a different pace.
   Option 2 "Look around": one big viewer. A mouse looks around by moving over it, a finger by dragging sideways; a warm
   light follows the pointer; scrolling the section into view walks you in (slow zoom). The room lenses open the next
   room like an iris from the lens that was pressed; the arrow keys move between lenses.
   Reduced motion: nothing moves; option 1 becomes a still row of all three rooms, option 2 swaps rooms instantly. */
(function () {
  'use strict';
  var W = window, D = document;
  var RM = W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, c) { return (c || D).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || D).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  function prog(el) { var r = el.getBoundingClientRect(), vh = W.innerHeight; return clamp((vh - r.top) / (vh + r.height), 0, 1); }

  var frame = [], ticking = false;
  function tick() { ticking = false; frame.forEach(function (f) { f(); }); }
  function request() { if (!ticking) { ticking = true; W.requestAnimationFrame(tick); } }

  /* ---------------------------------------------------------------- option 1: walk the shop */
  function walk(root) {
    var track = $('[data-cx1-track]', root), stops = $$('[data-cx1-stop]', track), chips = $$('[data-cx1-go]', root);
    if (!track || !stops.length) return;
    if (RM) { track.removeAttribute('tabindex'); return; } // a still grid (concepts.css); nothing to walk
    var cur = 0, pinned = -1, dragging = false, moved = 0, sx = 0, ss = 0, lx = 0, lt = 0, vx = 0, settle = 0, from = 0;
    function pad() { return parseFloat(W.getComputedStyle(track).paddingLeft) || 0; }
    function max() { return Math.max(0, track.scrollWidth - track.clientWidth); }
    function target(i) { return clamp(stops[i].offsetLeft - pad(), 0, max()); }
    function setCur(i) {
      cur = i;
      chips.forEach(function (c, k) { if (k === i) c.setAttribute('aria-current', 'step'); else c.removeAttribute('aria-current'); });
    }
    function go(i, instant) {
      i = clamp(i, 0, stops.length - 1); pinned = i; setCur(i);
      track.scrollTo({ left: target(i), behavior: instant ? 'auto' : 'smooth' });
    }
    function nearest(sl) {
      var best = 0, bd = Infinity;
      stops.forEach(function (s, i) { var d = Math.abs(target(i) - sl); if (d < bd) { bd = d; best = i; } });
      return best;
    }
    function paint() {
      var sl = track.scrollLeft, w = track.clientWidth || 1, m = max();
      stops.forEach(function (s, i) {
        var d = clamp((target(i) - sl) / (w * 0.55), -1, 1);
        s.style.setProperty('--d', d.toFixed(3)); s.style.setProperty('--ad', Math.abs(d).toFixed(3));
      });
      root.style.setProperty('--p', m > 0 ? (sl / m).toFixed(3) : '0');
      var best = nearest(sl);
      if (m > 0 && sl >= m - 2) best = stops.length - 1;
      if (!dragging && pinned >= 0 && Math.abs(target(pinned) - sl) < 3) best = pinned;
      if (best !== cur) setCur(best);
    }
    frame.push(paint);
    track.addEventListener('scroll', request, { passive: true });
    ['wheel', 'touchstart'].forEach(function (t) { track.addEventListener(t, function () { pinned = -1; }, { passive: true }); });

    // a mouse drags the strip (touch and trackpads scroll it natively); a throw carries it to the next room
    track.addEventListener('pointerdown', function (e) {
      moved = 0;
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      dragging = true; moved = 0; sx = lx = e.clientX; ss = track.scrollLeft; lt = W.performance.now(); vx = 0; pinned = -1; from = cur;
      clearTimeout(settle); track.classList.add('is-drag');
      try { track.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
    });
    track.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var now = W.performance.now(), dx = e.clientX - sx;
      moved = Math.max(moved, Math.abs(dx));
      vx = (e.clientX - lx) / Math.max(8, now - lt); lx = e.clientX; lt = now;
      track.scrollLeft = ss - dx;
    });
    function endDrag() {
      if (!dragging) return;
      dragging = false;
      // the room nearest where the throw would carry the strip; a drag of 40px or more always leaves the start room
      var i = nearest(track.scrollLeft - vx * 100), dx = lx - sx;
      if (i === from && Math.abs(dx) >= 40) i = from + (dx < 0 ? 1 : -1);
      go(i);
      settle = setTimeout(function () { track.classList.remove('is-drag'); }, 700); // snap returns once the glide ends
    }
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('dragstart', function (e) { e.preventDefault(); });
    // a click (or tap) on a room that is not in front walks to it; a drag never counts as a click
    stops.forEach(function (s, i) {
      s.addEventListener('click', function (e) { if (moved > 6) { e.preventDefault(); moved = 0; return; } if (i !== cur) go(i); });
    });
    // keys on the strip: arrows step, Home and End jump, Enter and Space walk on (and round again)
    track.addEventListener('keydown', function (e) {
      var k = e.key, n = stops.length, to = null;
      if (k === 'ArrowRight') to = cur + 1; else if (k === 'ArrowLeft') to = cur - 1;
      else if (k === 'Home') to = 0; else if (k === 'End') to = n - 1;
      else if (k === 'Enter' || k === ' ' || k === 'Spacebar') to = (cur + 1) % n;
      if (to === null) return;
      e.preventDefault(); go(clamp(to, 0, n - 1));
    });
    chips.forEach(function (c) { c.addEventListener('click', function () { go(+c.getAttribute('data-cx1-go')); }); });
    var lastW = track.clientWidth; // re-align after a real width change (a phone's toolbar resizing the height is not one)
    W.addEventListener('resize', function () { if (track.clientWidth !== lastW) { lastW = track.clientWidth; go(cur, true); } });
  }

  /* ---------------------------------------------------------------- option 2: look around */
  function look(root) {
    var stage = $('[data-cx2-stage]', root), views = $$('[data-cx2-view]', stage), btns = $$('[data-cx2-go]', root);
    var lbl = $('[data-cx2-label]', root), num = $('[data-cx2-num]', root);
    if (!stage || !views.length) return;
    var cur = 0, clear = 0;
    function show(i, ox, oy) {
      if (i === cur) return;
      var prev = views[cur], next = views[i];
      cur = i;
      btns.forEach(function (b, k) { b.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
      views.forEach(function (v, k) { if (k === i) v.removeAttribute('aria-hidden'); else v.setAttribute('aria-hidden', 'true'); });
      lbl.textContent = $('.cx2__rlbl', btns[i]).textContent; num.textContent = '0' + (i + 1);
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
    frame.push(function () { stage.style.setProperty('--z', (1.14 + 0.1 * clamp((prog(root) - 0.15) / 0.5, 0, 1)).toFixed(3)); });
  }

  function boot() {
    $$('[data-cx1]').forEach(walk);
    $$('[data-cx2]').forEach(look);
    W.addEventListener('scroll', request, { passive: true });
    W.addEventListener('resize', request);
    tick();
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot); else boot();
})();
