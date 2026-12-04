// Resolves WHERE the API lives, once, before any other script runs.
//
// The system lives on the barangay's own server at condelabak.cloud (Hostinger
// VPS since 2026-12-04): pages and API on one origin. The old GitHub Pages copy
// only sends visitors there — see OLD_HOME below.
var PERMANENT_API_BASE = "https://condelabak.cloud";
var OLD_HOME = { host: "arvesujohnpaul.github.io", path: "/Conde-Labac-System" };

// The old address keeps working as a doorway: same page, same ?query and
// #hash, on the new domain. replace() keeps the old URL out of the Back
// history. Nothing else on the page runs first, because this file loads first.
if (location.hostname === OLD_HOME.host) {
  var rest = location.pathname.indexOf(OLD_HOME.path) === 0
    ? location.pathname.slice(OLD_HOME.path.length)
    : location.pathname;
  location.replace("https://condelabak.cloud" + (rest || "/") + location.search + location.hash);
}

// Resolution priority — on any other HOSTED page:
//   1. PERMANENT_API_BASE above, and nothing else.
//
// On a page opened from localhost (development):
//   1. ?api=<url> in the address bar → saved to localStorage (one-off override /
//      testing; ?api= with empty value clears the saved override)
//   2. a previously-saved override in localStorage
//   3. same origin (the Express server serves this page too, so a relative
//      "/api/..." path just works)
//
// The ?api= override used to work everywhere, and it was saved permanently. A
// link to the real site ending in ?api=https://somewhere.else would silently
// re-point that browser — for good — and the next sign-in would send the
// email and password to somewhere.else. A hosted page now ignores the
// parameter and throws away any override an earlier visit saved.
(function () {
  var KEY = "condeApiBase";
  var host = location.hostname;
  var isLocal = host === "localhost" || host === "127.0.0.1" || host === "";
  // On the barangay's own server the pages and the API share one origin, so
  // a relative "/api/..." path is right and nothing needs waking.
  var isOwnServer = host === "condelabak.cloud" || host === "www.condelabak.cloud";
  if (isOwnServer) {
    try {
      localStorage.removeItem(KEY);
    } catch (e) {}
    window.API_BASE = "";
    return;
  }
  if (!isLocal) {
    try {
      localStorage.removeItem(KEY);
    } catch (e) {}
    window.API_BASE = PERMANENT_API_BASE;
    return;
  }
  try {
    var override = new URLSearchParams(location.search).get("api");
    if (override !== null) {
      if (override === "") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, override.replace(/\/+$/, "")); // trim trailing /
    }
  } catch (e) {}
  var saved = "";
  try {
    saved = localStorage.getItem(KEY) || "";
  } catch (e) {}
  // saved override wins; else same-origin.
  window.API_BASE = saved;
})();
