// password-reveal.js — the eye button beside a password box.
//
//   <div class="cp-field">
//     <input type="password" id="login-pass" … />
//     <button type="button" class="cp-eye" data-reveal="login-pass"
//             aria-pressed="false" aria-label="Show password"><i data-icon=eye></i></button>
//   </div>
//
// data-reveal names the box (or boxes, comma-separated) the button shows and
// hides: on the account application one button flips Password and Confirm
// Password together, as Change Password does, so the two can be compared.
//
// The same look as the Change Password dialog (.cp-eye in css/shared.css),
// which keeps its own toggle in js/change-password.js. It only ever changes
// what the screen shows — the value sent is the same either way.
(function () {
  function toggle(btn) {
    var ids = (btn.getAttribute("data-reveal") || "").split(",");
    var showing = false;
    ids.forEach(function (id) {
      var el = document.getElementById(id.trim());
      if (!el) return;
      showing = el.type === "password";
      el.type = showing ? "text" : "password";
    });
    btn.setAttribute("aria-pressed", showing ? "true" : "false");
    btn.setAttribute("aria-label", showing ? "Hide password" : "Show password");
    btn.title = showing ? "Hide password" : "Show password";
    btn.innerHTML = "<i data-icon=" + (showing ? "eye-off" : "eye") + "></i>";
  }

  // Pressing the button would otherwise take the focus out of the box, which
  // drops the caret and, on a phone, closes the keyboard mid-password.
  document.addEventListener("mousedown", function (e) {
    if (e.target.closest("[data-reveal]")) e.preventDefault();
  });
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-reveal]");
    if (btn) toggle(btn);
  });
})();
