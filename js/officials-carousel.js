// js/officials-carousel.js — the Barangay Officials row, rotating slowly.
//
// WHY THIS EXISTS
// The officials section is a fixed grid: three across on a desktop, two on a
// tablet, one on a phone (css/landing.css). A barangay council is larger than
// three — a Punong Barangay, seven Kagawad, the SK Chairperson, the Secretary
// and the Treasurer is a normal roster — and the Site Content editor lets
// staff add every one of them. The grid answered that by growing downwards,
// so the fourth official and everyone after sat in a second and third row
// that most visitors never scrolled to.
//
// So the row rotates instead: three stay on screen and the council moves
// through them, slowly enough to read a name and a role before it moves on.
//
// WHAT IT DOES NOT DO
// It does not rotate when there is nothing to rotate. With three officials or
// fewer on a desktop — which is what the fallback roster in js/site-config.js
// holds, and what a small council has — the section is left exactly as it was,
// a plain CSS grid, with no transform, no clones and no timer. The carousel
// is an enhancement on top of a layout that already works without it.
//
// It also does not rotate when the visitor has asked their system for reduced
// motion. Continuous movement in the corner of the eye is the exact thing that
// setting exists to stop, so the row stays a static grid there too.
//
// HOW THE LOOP IS SEAMLESS
// Clones of the first few cards are appended to the end of the track. The
// track slides one card at a time; when it reaches the first clone it is
// showing a copy of the start, so the transition is switched off, the track is
// snapped back to zero, and the transition is switched on again before the
// next tick. Nothing visibly jumps because the frame before the snap and the
// frame after it show the same cards.
//
// The clones are aria-hidden and taken out of the tab order: a screen reader
// should hear the council once, not one and a half times.
(function () {
  "use strict";

  // Slow was the brief. Four seconds is long enough to read "Kagawad — Health
  // & Sanitation" and the name above it; the slide itself is deliberately
  // longer than a UI transition so the row reads as drifting rather than
  // snapping.
  var DWELL_MS = 4000;
  var SLIDE_MS = 900;

  var state = null;

  function reducedMotion() {
    return (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  // css/landing.css owns the breakpoints; this reads the answer rather than
  // keeping a second copy of 900px and 600px that could drift from it.
  function visibleCount(el) {
    var raw = getComputedStyle(el).getPropertyValue("--officials-visible");
    var n = parseInt(raw, 10);
    return n > 0 ? n : 3;
  }

  function gapOf(track) {
    var g = parseFloat(getComputedStyle(track).columnGap);
    return isNaN(g) ? 0 : g;
  }

  function teardown() {
    if (!state) return;
    clearTimeout(state.timer);
    if (state.onResize) window.removeEventListener("resize", state.onResize);
    if (state.onVisibility) document.removeEventListener("visibilitychange", state.onVisibility);
    var track = state.track;
    track.style.transition = "";
    track.style.transform = "";
    for (var i = 0; i < state.clones.length; i++)
      if (state.clones[i].parentNode) state.clones[i].parentNode.removeChild(state.clones[i]);
    state.viewport.classList.remove("is-carousel");
    state.viewport.removeAttribute("role");
    state.viewport.removeAttribute("aria-label");
    state = null;
  }

  function step() {
    if (!state) return;
    if (state.paused || document.hidden) {
      state.timer = setTimeout(step, DWELL_MS);
      return;
    }
    state.index += 1;
    var track = state.track;
    track.style.transition = "transform " + SLIDE_MS + "ms cubic-bezier(0.4, 0, 0.2, 1)";
    track.style.transform = "translate3d(" + -(state.index * state.stride) + "px, 0, 0)";

    if (state.index >= state.count) {
      // The track is now showing the clones, which look identical to the
      // start. Snap back behind the visitor's eye once the slide has landed.
      setTimeout(function () {
        if (!state) return;
        state.index = 0;
        track.style.transition = "none";
        track.style.transform = "translate3d(0, 0, 0)";
        // Force the browser to apply the jump before the transition returns,
        // or it will animate the snap it was meant to hide.
        void track.offsetWidth;
        track.style.transition = "transform " + SLIDE_MS + "ms cubic-bezier(0.4, 0, 0.2, 1)";
      }, SLIDE_MS + 20);
    }
    state.timer = setTimeout(step, DWELL_MS);
  }

  function build() {
    var viewport = document.getElementById("officials-viewport");
    var track = document.getElementById("officials-grid");
    if (!viewport || !track) return;

    teardown();
    if (reducedMotion()) return;

    var cards = [];
    for (var i = 0; i < track.children.length; i++) cards.push(track.children[i]);
    if (!cards.length) return;

    var visible = visibleCount(viewport);
    // Nothing to rotate: three officials in three slots is a grid, not a
    // carousel, and spinning it would be movement for its own sake.
    if (cards.length <= visible) return;

    viewport.classList.add("is-carousel");
    viewport.setAttribute("role", "group");
    viewport.setAttribute("aria-label", "Barangay officials, rotating");

    // The flex sizing only applies once .is-carousel is on, so the card width
    // has to be measured after that class lands.
    var stride = cards[0].getBoundingClientRect().width + gapOf(track);
    if (!stride || stride < 1) {
      viewport.classList.remove("is-carousel");
      return;
    }

    var clones = [];
    for (var c = 0; c < visible; c++) {
      var clone = cards[c].cloneNode(true);
      clone.setAttribute("aria-hidden", "true");
      clone.classList.add("is-clone");
      var focusable = clone.querySelectorAll("a, button, input, [tabindex]");
      for (var f = 0; f < focusable.length; f++) focusable[f].setAttribute("tabindex", "-1");
      track.appendChild(clone);
      clones.push(clone);
    }

    state = {
      viewport: viewport,
      track: track,
      count: cards.length,
      stride: stride,
      index: 0,
      clones: clones,
      paused: false,
      timer: null,
      onResize: null,
      onVisibility: null,
    };

    // Reading a name should not be a race. Hovering the row, or tabbing into
    // it, holds it still.
    var hold = function () { if (state) state.paused = true; };
    var release = function () { if (state) state.paused = false; };
    viewport.addEventListener("mouseenter", hold);
    viewport.addEventListener("mouseleave", release);
    viewport.addEventListener("focusin", hold);
    viewport.addEventListener("focusout", release);
    // A touch is a read, not a hover: tapping the row pauses it too.
    viewport.addEventListener("touchstart", hold, { passive: true });
    viewport.addEventListener("touchend", release, { passive: true });

    // A background tab should not be animating. document.hidden is checked in
    // step() as well; this just wakes the row promptly on return.
    state.onVisibility = function () { if (state && !document.hidden) release(); };
    document.addEventListener("visibilitychange", state.onVisibility);

    // The card width and how many fit both change with the window, and the
    // stride measured at one width is wrong at the next. Rebuild rather than
    // patch, debounced so a drag-resize does not rebuild sixty times.
    var t;
    state.onResize = function () {
      clearTimeout(t);
      t = setTimeout(build, 200);
    };
    window.addEventListener("resize", state.onResize);

    state.timer = setTimeout(step, DWELL_MS);
  }

  window.OfficialsCarousel = { init: build, stop: teardown };
})();
