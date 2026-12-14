// js/officials-carousel.js — the Barangay Officials row, rotating slowly.
//
// WHY THIS EXISTS
// The officials section is a fixed grid: three across on a desktop, two on a
// tablet, one on a phone (css/landing.css). A barangay council is larger than
// three — the live roster is ten — and the Site Content editor lets staff add
// every one of them. The grid answered that by growing downwards, so the
// fourth official and everyone after sat in rows most visitors never
// scrolled to.
//
// So the row rotates instead: three stay on screen and the council moves
// through them, slowly enough to read a name and a role before it moves on.
// The card either side shows at the edges, faded out, so it is obvious there
// is more in both directions; an arrow on each side moves it by hand, and
// "View all" opens the whole council at once for a reader who is looking for
// one particular person rather than waiting for them to come round.
//
// WHAT IT DOES NOT DO
// It does not rotate when there is nothing to rotate. With three officials or
// fewer on a desktop the section is left exactly as it was — a plain CSS
// grid, no transform, no clones, no timer — and the arrows and "View all"
// stay hidden, because a control that cannot do anything is worse than no
// control. It also does not rotate when the visitor has asked their system
// for reduced motion.
//
// HOW THE LOOP IS SEAMLESS, BOTH WAYS
// Copies of the last few cards are put before the first, and copies of the
// first few after the last, so there is always a real-looking card waiting on
// either side. The track slides one card at a time; when it lands on a copy
// it is showing something identical to the card it stands in for, so the
// transition is switched off, the track is moved to that original, and the
// transition is switched on again. Nothing visibly jumps because the frame
// before and the frame after show the same thing.
//
// The copies are aria-hidden and taken out of the tab order: a screen reader
// should hear the council once, not twice over.
(function () {
  "use strict";

  // Slow was the brief. Four seconds is long enough to read "Kagawad —
  // Health & Sanitation" and the name above it; the slide itself is longer
  // than a UI transition so the row reads as drifting rather than snapping.
  var DWELL_MS = 4000;
  var SLIDE_MS = 900;
  var EASE = "cubic-bezier(0.4, 0, 0.2, 1)";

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
    var n = parseInt(getComputedStyle(el).getPropertyValue("--officials-visible"), 10);
    return n > 0 ? n : 3;
  }

  function gapOf(track) {
    var g = parseFloat(getComputedStyle(track).columnGap);
    return isNaN(g) ? 0 : g;
  }

  function setX() {
    state.track.style.transform =
      "translate3d(" + -(state.index * state.stride) + "px, 0, 0)";
  }

  // Land on a real card. If the last slide finished on one of the copies, the
  // track is moved to the original it stands in for with the transition off,
  // which is invisible because the two look the same.
  function normalize() {
    if (!state) return;
    var i = state.index;
    if (i >= state.lead + state.count) i -= state.count;
    else if (i < state.lead) i += state.count;
    if (i === state.index) return;
    state.index = i;
    state.track.style.transition = "none";
    setX();
    // Force the jump to be applied before a transition can animate it.
    void state.track.offsetWidth;
  }

  function go(delta) {
    if (!state) return;
    // Clicking faster than the slide could otherwise walk off the end of the
    // copies; coming back into range first means it never gets more than one
    // card past a real one.
    normalize();
    state.index += delta;
    state.track.style.transition = "transform " + SLIDE_MS + "ms " + EASE;
    setX();
    state.gen += 1;
    var gen = state.gen;
    setTimeout(function () {
      if (!state || state.gen !== gen) return;
      normalize();
    }, SLIDE_MS + 20);
  }

  function restartTimer() {
    if (!state) return;
    clearTimeout(state.timer);
    state.timer = setTimeout(tick, DWELL_MS);
  }

  function tick() {
    if (!state) return;
    if (state.paused || state.modalOpen || document.hidden) {
      state.timer = setTimeout(tick, DWELL_MS);
      return;
    }
    go(1);
    state.timer = setTimeout(tick, DWELL_MS);
  }

  // ── The whole council, in a modal ────────────────────────────────────
  // Built from the cards already on the page rather than from a second fetch:
  // js/site-config.js has drawn them, and the text in them is the text this
  // list wants. Nodes are cloned and read through textContent, so nothing is
  // re-parsed as markup on the way.
  function fillModal(cards) {
    var box = document.getElementById("officials-all");
    if (!box) return;
    box.innerHTML = "";
    cards.forEach(function (card) {
      var item = document.createElement("div");
      item.className = "officials-all-item";

      var avatar = card.querySelector(".official-avatar");
      if (avatar) item.appendChild(avatar.cloneNode(true));

      var text = document.createElement("div");
      text.className = "officials-all-text";
      [
        [".official-name", "officials-all-name"],
        [".official-role", "officials-all-role"],
        [".official-desc", "officials-all-desc"],
      ].forEach(function (pair) {
        var src = card.querySelector(pair[0]);
        if (!src || !src.textContent.trim()) return;
        var line = document.createElement("div");
        line.className = pair[1];
        line.textContent = src.textContent.trim();
        text.appendChild(line);
      });
      item.appendChild(text);
      box.appendChild(item);
    });
  }

  function openAll() {
    var modal = document.getElementById("modal-officials");
    if (!modal) return;
    modal.classList.add("open");
    if (state) state.modalOpen = true;
    var close = modal.querySelector(".modal-close");
    if (close) close.focus();
  }

  function onEscape(e) {
    if (e.key !== "Escape") return;
    var modal = document.getElementById("modal-officials");
    if (!modal || !modal.classList.contains("open")) return;
    modal.classList.remove("open");
    if (state) state.modalOpen = false;
  }

  // closeServiceModal() in index.html only strips the class; the row has to
  // learn that it may start moving again, and a click on the backdrop or the
  // × never reaches this file.
  function watchModal() {
    var modal = document.getElementById("modal-officials");
    if (!modal || modal.getAttribute("data-watched")) return;
    modal.setAttribute("data-watched", "1");
    document.addEventListener("keydown", onEscape);
    if (typeof MutationObserver !== "function") return;
    new MutationObserver(function () {
      if (state) state.modalOpen = modal.classList.contains("open");
    }).observe(modal, { attributes: true, attributeFilter: ["class"] });
  }

  function teardown() {
    if (!state) return;
    clearTimeout(state.timer);
    if (state.onResize) window.removeEventListener("resize", state.onResize);
    var track = state.track;
    track.style.transition = "";
    track.style.transform = "";
    state.clones.forEach(function (c) {
      if (c.parentNode) c.parentNode.removeChild(c);
    });
    state.frame.classList.remove("is-carousel");
    state.viewport.removeAttribute("role");
    state.viewport.removeAttribute("aria-label");
    state = null;
  }

  function cloneOf(card) {
    var c = card.cloneNode(true);
    c.setAttribute("aria-hidden", "true");
    c.classList.add("is-clone");
    var focusable = c.querySelectorAll("a, button, input, [tabindex]");
    for (var i = 0; i < focusable.length; i++)
      focusable[i].setAttribute("tabindex", "-1");
    return c;
  }

  function build() {
    var frame = document.getElementById("officials-carousel");
    var viewport = document.getElementById("officials-viewport");
    var track = document.getElementById("officials-grid");
    if (!frame || !viewport || !track) return;

    teardown();
    watchModal();

    var cards = [];
    for (var i = 0; i < track.children.length; i++) {
      var el = track.children[i];
      if (!el.classList.contains("is-clone")) cards.push(el);
    }
    if (!cards.length) return;

    // Filled before the early exits below so the list is right whoever opens
    // it. The button itself is shown by CSS only once the row is rotating —
    // with three officials all three are already on screen, and a "View all"
    // that shows the same three is a button that does nothing.
    fillModal(cards);
    var viewAll = document.getElementById("officials-viewall");
    if (viewAll && !viewAll.getAttribute("data-wired")) {
      viewAll.setAttribute("data-wired", "1");
      viewAll.addEventListener("click", openAll);
    }

    if (reducedMotion()) return;

    var visible = visibleCount(viewport);
    // Nothing to rotate: three officials in three slots is a grid, not a
    // carousel, and spinning it would be movement for its own sake.
    if (cards.length <= visible) return;

    frame.classList.add("is-carousel");
    viewport.setAttribute("role", "group");
    viewport.setAttribute("aria-label", "Barangay officials, rotating");

    // The flex sizing only applies once .is-carousel is on, so the card width
    // has to be measured after that class lands.
    var stride = cards[0].getBoundingClientRect().width + gapOf(track);
    if (!stride || stride < 1) {
      frame.classList.remove("is-carousel");
      return;
    }

    var clones = [];
    var c;
    // Copies of the last few, before the first: what a "previous" lands on.
    // Each goes in front of the first REAL card, not at track.firstChild —
    // inserting at the front each time would put them in backwards, and the
    // card peeking on the left would be the wrong one.
    for (c = cards.length - visible; c < cards.length; c++) {
      var lead = cloneOf(cards[c]);
      track.insertBefore(lead, cards[0]);
      clones.push(lead);
    }
    // …and copies of the first few after the last, for "next".
    for (c = 0; c < visible; c++) {
      var trail = cloneOf(cards[c]);
      track.appendChild(trail);
      clones.push(trail);
    }

    state = {
      frame: frame,
      viewport: viewport,
      track: track,
      count: cards.length,
      lead: visible,
      stride: stride,
      index: visible, // the first real card, with its copies behind it
      clones: clones,
      paused: false,
      modalOpen: false,
      gen: 0,
      timer: null,
      onResize: null,
    };
    track.style.transition = "none";
    setX();
    void track.offsetWidth;

    // Reading a name should not be a race. Hovering the row, tabbing into it
    // or touching it holds it still.
    var hold = function () { if (state) state.paused = true; };
    var release = function () { if (state) state.paused = false; };
    frame.addEventListener("mouseenter", hold);
    frame.addEventListener("mouseleave", release);
    frame.addEventListener("focusin", hold);
    frame.addEventListener("focusout", release);
    frame.addEventListener("touchstart", hold, { passive: true });
    frame.addEventListener("touchend", release, { passive: true });

    var prev = document.getElementById("officials-prev");
    var next = document.getElementById("officials-next");
    // A hand on the wheel wins: moving it by arrow restarts the dwell, so the
    // card just asked for is not whisked away a moment later.
    if (prev) prev.onclick = function () { go(-1); restartTimer(); };
    if (next) next.onclick = function () { go(1); restartTimer(); };

    // The card width and how many fit both change with the window, and a
    // stride measured at one width is wrong at the next. Rebuild rather than
    // patch, debounced so a drag-resize does not rebuild sixty times.
    var t;
    state.onResize = function () {
      clearTimeout(t);
      t = setTimeout(build, 200);
    };
    window.addEventListener("resize", state.onResize);

    state.timer = setTimeout(tick, DWELL_MS);
  }

  window.OfficialsCarousel = { init: build, stop: teardown, showAll: openAll };
})();
