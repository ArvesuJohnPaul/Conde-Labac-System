// js/hero-dots.js — the hero's dot grid, made to move out of the pointer's way.
//
// css/landing.css paints that grid as ONE 26px tile repeated across
// .hero::before. A repeated image has no parts: there is no dot #412 to move,
// and shifting the tile shifts all ~1,800 of them identically. So this file
// puts a <canvas> in the same place holding the same grid as real points, and
// pushes the ones near the pointer outward.
//
// It only takes over when the visit can use it:
//   * the device has a real pointer — a phone has no cursor, so there the CSS
//     tile stays and this costs nothing beyond parsing the file
//   * prefers-reduced-motion is not set (watched live, like motion.js)
//   * canvas works
// Otherwise .hero::before is left exactly as it is today, which is also what a
// visitor with JavaScript off sees. Nothing here is load-bearing: the hero
// looks finished whether or not any of it runs.
(function () {
  "use strict";

  var CFG = {
    grid: 26, //   px between dots. MUST match background-size on .hero::before.
    dotR: 1, //    resting radius, matching the 1px stop in that gradient
    radius: 160, // px around the pointer that feels anything
    // px a dot is shoved when the pointer is right on top of it. This is also
    // the radius of the clearing, because the falloff below never lets one dot
    // overtake another: the innermost dot lands exactly this far out and every
    // dot behind it stays behind it. One cell (26) leaves a hole too small to
    // read as a bubble, so: two.
    push: 52,
    dim: 0.05, //  resting alpha, matching the CSS tile
    lit: 0.16, //  alpha at full displacement
    grow: 0.6, //  how much bigger a fully pushed dot gets
    out: 0.35, //  how fast a dot flees: most of the way in a few frames
    back: 0.1, //  how fast it drifts home: slower, so there is a wake
    bands: 7, //   brightness steps — see draw() for why not one per dot
    // px of movement in one frame below which nothing is happening. Both the
    // stop-animating test and the snap-home test are derived from this one
    // number: set independently they leave a gap a dot can be stranded in,
    // too still to count as moving but not close enough to be put home.
    eps: 0.02,
  };

  var TAU = Math.PI * 2;
  var hero = null;
  var canvas = null;
  var ctx = null;
  var raf = 0;
  var w = 0;
  var h = 0;
  var dots = [];
  var bands = [];
  var pointer = { x: 0, y: 0, on: false };
  var onScreen = true;
  var resizeTimer = 0;

  var reduceQuery =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  var pointerQuery =
    window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)");

  function allowed() {
    if (!pointerQuery || !pointerQuery.matches) return false; // no cursor here
    if (reduceQuery && reduceQuery.matches) return false;
    return true;
  }

  // ── The grid ─────────────────────────────────────────────────────────────
  // The CSS gradient centres its dot in the tile, so the first one sits at
  // (13, 13) and not (0, 0). Starting at half a cell puts these in the same
  // places, which is what makes the swap invisible.
  function build() {
    var r = hero.getBoundingClientRect();
    w = Math.round(r.width);
    h = Math.round(r.height);
    if (!w || !h) return;
    // Capped at 2: past that the extra pixels cost real time and buy nothing
    // on a 1px dot.
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    dots.length = 0;
    for (var y = CFG.grid / 2; y < h; y += CFG.grid)
      for (var x = CFG.grid / 2; x < w; x += CFG.grid)
        dots.push({ hx: x, hy: y, x: x, y: y, a: 0 });
  }

  // ── A frame ──────────────────────────────────────────────────────────────
  function step() {
    raf = 0;
    var cx = pointer.x;
    var cy = pointer.y;
    var on = pointer.on;
    var R = CFG.radius;
    var R2 = R * R;
    var moving = false;
    var i;

    for (i = 0; i < dots.length; i++) {
      var d = dots[i];
      var tx = d.hx;
      var ty = d.hy;

      // Measured from where the dot BELONGS, not where it currently is. From
      // its current position the push weakens as the dot retreats, which lets
      // it spring back into range and buzz; from home the field is fixed and
      // every dot has exactly one place to be.
      if (on) {
        var dx = d.hx - cx;
        var dy = d.hy - cy;
        var d2 = dx * dx + dy * dy;
        if (d2 < R2) {
          var s, k;
          if (d2 < 1e-6) {
            // The pointer is exactly on this dot, so there is no direction
            // away from it to use — dx and dy are both zero and it would be
            // the one dot left sitting in the middle of its own clearing.
            // Any direction will do; right is as good as another.
            tx = d.hx + CFG.push;
            ty = d.hy;
          } else {
            var dist = Math.sqrt(d2);
            s = 1 - dist / R;
            s *= s; // squared: strong in the middle, nothing at all at the rim
            k = (CFG.push * s) / dist;
            tx = d.hx + dx * k;
            ty = d.hy + dy * k;
          }
        }
      }

      // Fleeing is quick, returning is slow. One rate for both reads as the
      // whole field sloshing; two gives the trail behind a moving pointer.
      var wasX = d.x;
      var wasY = d.y;
      var curOff = (d.x - d.hx) * (d.x - d.hx) + (d.y - d.hy) * (d.y - d.hy);
      var tgtOff = (tx - d.hx) * (tx - d.hx) + (ty - d.hy) * (ty - d.hy);
      var rate = tgtOff > curOff ? CFG.out : CFG.back;
      d.x += (tx - d.x) * rate;
      d.y += (ty - d.y) * rate;

      var ox = d.x - d.hx;
      var oy = d.y - d.hy;
      var off = Math.sqrt(ox * ox + oy * oy);

      // A dot on its way home IS home once its next step would be too small
      // to see. Easing only ever approaches the target, so without this the
      // dot stalls a fraction of a pixel out — and a 1px dot at x.2 is
      // painted faintly across two pixels instead of cleanly onto one, so the
      // settled grid comes back measurably brighter than the one first drawn.
      // Deriving the threshold from eps is what keeps it in step with the
      // movement test below: a dot snaps on the same frame it stops counting.
      if (!tgtOff && off * CFG.back <= CFG.eps) {
        d.x = d.hx;
        d.y = d.hy;
        off = 0;
      }

      // "Did this dot actually move", not "is it displaced". Those differ
      // while the pointer rests: the dots around it are held out of place but
      // nothing is changing, and the field should stop asking for frames.
      if (Math.abs(d.x - wasX) > CFG.eps || Math.abs(d.y - wasY) > CFG.eps)
        moving = true;

      // Brightness follows DISPLACEMENT, not distance from the pointer, so a
      // dot still on its way home stays lit. That is what makes the wake.
      d.a = off > CFG.push ? 1 : off / CFG.push;
    }

    draw();
    if (moving && onScreen) raf = requestAnimationFrame(step);
  }

  // ── Painting ─────────────────────────────────────────────────────────────
  // One fill per brightness band rather than one per dot. Setting fillStyle
  // 1,800 times a frame is the expensive part of a field like this; the dots
  // are grouped into 7 shades and drawn as 7 paths instead. The resting band
  // holds almost all of them almost all of the time.
  function draw() {
    ctx.clearRect(0, 0, w, h);
    var last = CFG.bands - 1;
    var b;
    for (b = 0; b <= last; b++) bands[b].length = 0;
    for (var i = 0; i < dots.length; i++) {
      var d = dots[i];
      bands[d.a ? Math.round(d.a * last) : 0].push(d);
    }
    for (b = 0; b <= last; b++) {
      var list = bands[b];
      if (!list.length) continue;
      var t = b / last;
      var r = CFG.dotR * (1 + CFG.grow * t);
      ctx.beginPath();
      for (var j = 0; j < list.length; j++) {
        var p = list[j];
        ctx.moveTo(p.x + r, p.y);
        ctx.arc(p.x, p.y, r, 0, TAU);
      }
      ctx.fillStyle =
        "rgba(255,255,255," + (CFG.dim + (CFG.lit - CFG.dim) * t) + ")";
      ctx.fill();
    }
  }

  function kick() {
    if (!raf && canvas && onScreen) raf = requestAnimationFrame(step);
  }

  // ── Wiring ───────────────────────────────────────────────────────────────
  function activate() {
    if (canvas || !hero || !allowed()) return;
    var el = document.createElement("canvas");
    var c = el.getContext && el.getContext("2d");
    if (!c) return;
    canvas = el;
    ctx = c;
    canvas.className = "hero-dots";
    canvas.setAttribute("aria-hidden", "true"); // decoration, not content
    if (!bands.length)
      for (var b = 0; b < CFG.bands; b++) bands.push([]);
    hero.insertBefore(canvas, hero.firstChild);
    hero.classList.add("has-hero-dots"); // hides the CSS tile underneath
    build();
    draw(); // the resting grid, before anyone has moved a pointer
  }

  function deactivate() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    canvas = null;
    ctx = null;
    dots.length = 0;
    pointer.on = false;
    if (hero) hero.classList.remove("has-hero-dots"); // the tile comes back
  }

  function init() {
    hero = document.querySelector(".hero");
    if (!hero) return; // every page but the landing page

    hero.addEventListener("pointermove", function (e) {
      if (!canvas || e.pointerType === "touch") return;
      var r = hero.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
      pointer.on = true;
      kick();
    });
    hero.addEventListener("pointerleave", function () {
      pointer.on = false;
      kick(); // let them walk home rather than snapping
    });

    // Alt-tabbing away with the pointer still over the hero never produces a
    // pointerleave, and the loop has by then stopped because nothing was
    // changing — so the bubble would be frozen mid-field on return.
    window.addEventListener("blur", function () {
      if (!pointer.on) return;
      pointer.on = false;
      kick();
    });

    // Scrolled past, or the tab went to the background: stop drawing. A hero
    // nobody is looking at should not cost a frame.
    if (window.IntersectionObserver)
      new IntersectionObserver(function (entries) {
        onScreen = entries[0].isIntersecting;
        if (!onScreen) {
          pointer.on = false;
          if (raf) cancelAnimationFrame(raf);
          raf = 0;
        } else kick();
      }).observe(hero);

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      } else kick();
    });

    // The hero's height moves with the window and with its own content.
    if (window.ResizeObserver)
      new ResizeObserver(function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
          if (!canvas) return;
          build();
          draw();
        }, 120);
      }).observe(hero);

    // Read live: someone who turns motion off mid-visit should not have to
    // reload, and someone who turns it back on should get it back.
    if (reduceQuery && reduceQuery.addEventListener)
      reduceQuery.addEventListener("change", function () {
        if (allowed()) activate();
        else deactivate();
      });

    activate();
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
})();
