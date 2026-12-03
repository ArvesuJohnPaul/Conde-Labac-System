// js/pages/archive.js — the system recycle bin. Deleting a resident,
// certificate request, blotter report, feedback entry, announcement, or
// official now snapshots it to the shared `archive` table (see the server's
// archive-service.js) instead of destroying it, so it can be restored here.
// Deleted GIS map buildings keep their own section further down, and the
// database backup (routes/backup.js) is the last card.
window.CURRENT_PAGE = "archive";

function renderPage() {
  renderArchive();
  loadDeletedRecords();
  syncArchivedBuildingsFromServer();
  loadBackupStatus();
}

// ── Deleted records (residents / certificates / blotter / feedback / site) ────
let deletedRecords = [];

const ARCHIVE_MODULE_META = {
  residency: { icon: "houses", label: "Resident" },
  certificates: { icon: "file-text", label: "Certificate" },
  incidents: { icon: "siren", label: "Blotter / Incident" },
  feedback: { icon: "message-square", label: "Feedback" },
  announcements: { icon: "megaphone", label: "Announcement" },
  officials: { icon: "users", label: "Official" },
  content: { icon: "phone", label: "Hotline" },
  users: { icon: "user", label: "User Account" },
  audit: { icon: "clipboard", label: "Cleared Audit Entries" },
};

// How long a scheduled snapshot has left, as a phrase and a severity. Most
// archive rows have no schedule at all — they wait for a person — so this
// returns null for them rather than inventing a deadline.
function archiveCountdown(purgeAfter) {
  if (!purgeAfter) return null;
  const due = new Date(purgeAfter);
  if (isNaN(due)) return null;
  const days = Math.ceil((due.getTime() - Date.now()) / 86400000);
  const on = due.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  // Past due but still listed: the daily sweep has not run yet. Say that,
  // rather than showing a negative countdown.
  if (days <= 0)
    return { tone: "due", text: `Due for permanent deletion (${on})` };
  if (days <= 7)
    return { tone: "soon", text: `Permanently deleted in ${days} day${days === 1 ? "" : "s"} — ${on}` };
  return { tone: "ok", text: `Permanently deleted in ${days} days — ${on}` };
}

const archiveAccountId = () => (getSession() || {}).account_id || null;

async function loadDeletedRecords() {
  const list = document.getElementById("deleted-records-list");
  if (list) list.innerHTML = skeletonRows(4);
  try {
    deletedRecords = await apiGet("/api/archive");
  } catch (e) {
    if (list)
      list.innerHTML = `<div class="resident-empty">Could not load the archive (${archiveEscapeHtml(
        e.message
      )}).</div>`;
    return;
  }
  renderDeletedRecords();
}

function renderDeletedRecords() {
  const list = document.getElementById("deleted-records-list");
  const count = document.getElementById("deleted-records-count");
  if (count)
    count.textContent = `${deletedRecords.length} item${
      deletedRecords.length !== 1 ? "s" : ""
    }`;
  if (!list) return;
  if (!deletedRecords.length) {
    list.innerHTML = `<div class="resident-empty">Nothing in the recycle bin. Deleted records across the system appear here and can be restored.</div>`;
    return;
  }
  const page = paginate(
    "archive-records",
    deletedRecords,
    renderDeletedRecords,
    null,
    "#deleted-records-list"
  );
  list.innerHTML = page.items
    .map((r) => {
      const meta = ARCHIVE_MODULE_META[r.module] || {
        icon: "archive",
        label: r.typeLabel || "Record",
      };
      const when = r.archivedAt ? new Date(r.archivedAt).toLocaleString() : "";
      const sub = [
        r.typeLabel || meta.label,
        r.subtitle,
        r.archivedBy ? "by " + r.archivedBy : "",
        when,
      ]
        .filter(Boolean)
        .map(archiveEscapeHtml)
        .join(" · ");
      const countdown = archiveCountdown(r.purgeAfter);
      return `
        <div class="archive-card">
          <div class="archive-icon"><i data-icon="${meta.icon}"></i></div>
          <div class="archive-meta">
            <div class="archive-name">${archiveEscapeHtml(r.title || meta.label)}</div>
            <div class="archive-info">${sub}</div>
            ${
              countdown
                ? `<div class="archive-timer archive-timer-${countdown.tone}">
                     <i data-icon="clock"></i> ${archiveEscapeHtml(countdown.text)}
                   </div>`
                : ""
            }
          </div>
          <div class="archive-actions">
            <button class="btn btn-sm btn-gold" onclick="restoreDeletedRecord(${r.archiveId})">
              <i data-icon="refresh"></i> Restore
            </button>
            ${
              // No manual delete for cleared audit entries. They already have a
              // timer, and the whole point of an audit trail is that the person
              // it incriminates cannot reach in and remove it. The server
              // refuses this too (routes/archive.js) — hiding the button alone
              // would only stop the honest.
              r.table === "audit_log"
                ? `<span class="archive-locked" title="Removed automatically when the retention timer ends — it cannot be deleted by hand."><i data-icon="lock"></i></span>`
                : `<button class="btn btn-sm btn-outline btn-archive-purge" title="Delete permanently" onclick="purgeDeletedRecord(${r.archiveId})">
              <i data-icon="trash"></i>
            </button>`
            }
          </div>
        </div>`;
    })
    .join("") + page.html;
  if (typeof hydrateIcons === "function") hydrateIcons(list);
}

async function restoreDeletedRecord(archiveId) {
  const rec = deletedRecords.find((r) => r.archiveId === archiveId);
  try {
    await apiPost(`/api/archive/${archiveId}/restore`, {
      account_id: archiveAccountId(),
    });
  } catch (e) {
    showToast("Could not restore: " + e.message, "<i data-icon=triangle-alert></i>");
    return;
  }
  if (typeof logAudit === "function")
    logAudit(
      "ARCHIVE_RESTORE",
      `Restored ${rec ? rec.typeLabel + " — " + rec.title : "record #" + archiveId}`,
      "info",
      "archive"
    );
  deletedRecords = deletedRecords.filter((r) => r.archiveId !== archiveId);
  renderDeletedRecords();
  showToast("Record restored", "<i data-icon=refresh></i>");
}

async function purgeDeletedRecord(archiveId) {
  const rec = deletedRecords.find((r) => r.archiveId === archiveId);
  const meta = (rec && ARCHIVE_MODULE_META[rec.module]) || { icon: "archive" };
  // The one irreversible action in the system — it gets the bluntest wording.
  const ok = await uiConfirm({
    icon: "triangle-alert",
    title: "Permanently delete this record?",
    message:
      "The recycle bin is the last copy. Once it is gone from here, there is nothing left to restore.",
    target: {
      icon: meta.icon,
      label: rec ? `${rec.typeLabel || "Record"} — ${rec.title}` : "This record",
    },
    notes: [
      {
        icon: "triangle-alert",
        text: "This cannot be undone. Restore it instead if you are not certain.",
      },
      {
        icon: "clipboard",
        text: "The permanent deletion is recorded in the Audit Log as a critical event.",
      },
    ],
    confirmLabel: "Delete Permanently",
    confirmIcon: "trash",
  });
  if (!ok) return;
  try {
    await apiDelete(`/api/archive/${archiveId}?account_id=${archiveAccountId() || ""}`);
  } catch (e) {
    showToast("Could not delete: " + e.message, "<i data-icon=triangle-alert></i>");
    return;
  }
  if (typeof logAudit === "function")
    logAudit(
      "ARCHIVE_PURGE",
      `Permanently deleted ${
        rec ? rec.typeLabel + " — " + rec.title : "record #" + archiveId
      }`,
      "critical",
      "archive"
    );
  deletedRecords = deletedRecords.filter((r) => r.archiveId !== archiveId);
  renderDeletedRecords();
  showToast("Record permanently deleted", "<i data-icon=trash></i>");
}

// ── Page scaffold ─────────────────────────────────────────────────────────────
function renderArchive() {
  setContent(`
    <div class="page-header"><h2 class="page-title">Archive</h2><p class="page-desc">Deleted records to restore, and backups of the whole database</p></div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">Deleted Records <span id="deleted-records-count" class="badge badge-gray"></span></div>
        <button class="btn btn-sm btn-outline" onclick="loadDeletedRecords()"><i data-icon=refresh></i> Refresh</button>
      </div>
      <p class="modal-help-text">Deleted records from across the system. Restoring puts one back exactly where it was. Every delete, restore and permanent delete is written to the Audit Log.</p>
      <p class="modal-help-text">Items are kept <strong>30 days</strong>, then deleted automatically. Cleared audit entries are kept <strong>90 days</strong>, and cannot be deleted by hand — only the 90 days removes them.</p>
      <div id="deleted-records-list">${skeletonRows(4)}</div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">Deleted Map Buildings</div>
      </div>
      <div id="archived-buildings-list">${renderArchivedBuildingsList()}</div>
    </div>

    <div class="card" id="backup-card">
      <div class="card-header">
        <div class="card-title">Database Backup</div>
        <span id="backup-action"></span>
      </div>
      <p class="modal-help-text">A backup is one file holding every record in the system — residents, households, certificates, reports, feedback, the map and the accounts. Take one at least <strong>once a week</strong>, and keep it off this computer: on a USB drive kept in the barangay hall, for example, with BitLocker or a password on it.</p>
      <div id="backup-status">${skeletonRows(2)}</div>
    </div>
  `);
}

// ── Database backup ───────────────────────────────────────────────────────────
// This card used to be a picture of one: three files typed into the page,
// dated 2025, whose buttons showed a message and wrote "Manual backup started"
// to the audit log. Nothing was ever copied. The download below is the real
// thing (server: routes/backup.js, backup-service.js), and the dates shown
// are read from backup_log, which the server writes only once a whole file
// has gone out.
let backupState = null;

function backupSize(bytes) {
  const n = Number(bytes) || 0;
  return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
}

function backupWhen(at) {
  return new Date(at).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

async function loadBackupStatus() {
  const box = document.getElementById("backup-status");
  if (!box) return;
  try {
    backupState = await apiGet("/api/backup/status");
  } catch (e) {
    box.innerHTML = `<div class="resident-empty">Could not read the backup record (${archiveEscapeHtml(e.message)}).</div>`;
    return;
  }
  renderBackupStatus();
}

function renderBackupStatus() {
  const box = document.getElementById("backup-status");
  const action = document.getElementById("backup-action");
  const s = backupState;
  if (!box || !s) return;
  if (action)
    action.innerHTML = s.can_download
      ? `<button class="btn btn-sm btn-gold" id="backup-download-btn" onclick="downloadDatabaseBackup(this)"><i data-icon=download></i> Download Backup</button>`
      : "";

  // How long since the last one, said as a deadline when it is overdue —
  // the only line on this card that changes without anybody touching it.
  let tone, text;
  if (!s.last) {
    tone = "due";
    text = "No backup has been taken yet.";
  } else if (s.overdue) {
    tone = "due";
    text = `The last backup was ${s.days_since} days ago — take one now.`;
  } else {
    tone = "ok";
    text =
      s.days_since === 0
        ? "Last backup taken today."
        : `Last backup taken ${s.days_since} day${s.days_since === 1 ? "" : "s"} ago. The next is due in ${s.warn_after_days - s.days_since} day${s.warn_after_days - s.days_since === 1 ? "" : "s"}.`;
  }
  const rows = (s.recent || [])
    .map(
      (b) => `
        <div class="archive-card">
          <div class="archive-icon"><i data-icon="database"></i></div>
          <div class="archive-meta">
            <div class="archive-name">${archiveEscapeHtml(b.file_name)}</div>
            <div class="archive-info">${[
              backupWhen(b.taken_at),
              b.taken_by ? "by " + b.taken_by : "",
              backupSize(b.bytes),
              `${Number(b.row_count).toLocaleString()} records`,
            ]
              .filter(Boolean)
              .map(archiveEscapeHtml)
              .join(" · ")}</div>
          </div>
        </div>`
    )
    .join("");
  box.innerHTML = `
    <div class="archive-timer archive-timer-${tone}" id="backup-due">
      <i data-icon="${tone === "ok" ? "check-circle" : "triangle-alert"}"></i> ${archiveEscapeHtml(text)}
    </div>
    ${rows ? `<div class="backup-list">${rows}</div>` : ""}
    <p class="modal-help-text">${
      s.can_download
        ? "The file holds every resident's personal data and every account's password, scrambled. Never send it by chat or email. Downloading one is written to the Audit Log."
        : "Only an Admin can download a backup."
    } Putting a backup back replaces every record with the file's, except that the Audit Log keeps its newer entries. It is not done from this page: whoever maintains the server runs <code>npm run db:restore</code> with the database's administrator account (DEPLOY.md, Backups).</p>`;
  if (typeof hydrateIcons === "function") hydrateIcons(document.getElementById("backup-card"));
}

// The file ends with a checksum of everything above it. Checked here, before
// anything is saved: a download cut off halfway still "succeeds" as far as
// the browser is concerned, and a half file found on the day it is needed is
// worse than no file.
async function verifyBackupFile(buf) {
  const bytes = new Uint8Array(buf);
  const tail = new TextDecoder().decode(bytes.subarray(Math.max(0, bytes.length - 200)));
  const m = tail.match(/\n-- sha256: ([0-9a-f]{64})\n$/);
  if (!m) throw new Error("the file arrived incomplete. Try again.");
  if (window.crypto && crypto.subtle) {
    const body = bytes.subarray(0, bytes.length - (m[0].length - 1));
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", body));
    const hex = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
    if (hex !== m[1]) throw new Error("the file arrived damaged — its checksum does not match. Try again.");
  }
  return m[1];
}

async function downloadDatabaseBackup(btn) {
  const ok = await uiConfirm({
    tone: "accent", // nothing is lost by saying yes — not the red delete dialog
    icon: "database",
    title: "Download a backup of the whole database?",
    message:
      "The file holds every record in the system, including residents' personal data. Save it somewhere only the barangay can open.",
    notes: [
      { icon: "lock", text: "Keep it on an encrypted drive. Never send it by chat or email." },
      { icon: "clipboard", text: "The download is recorded in the Audit Log under your name." },
    ],
    confirmLabel: "Download Backup",
    confirmIcon: "download",
  });
  if (!ok) return;
  const label = btn ? btn.innerHTML : "";
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = "<i data-icon=refresh></i> Preparing…";
    if (typeof hydrateIcons === "function") hydrateIcons(btn);
  }
  try {
    // Fetched by hand rather than through apiGet: the answer is a file, not
    // JSON. The session token goes in the header, so a plain link could not
    // carry it.
    if (typeof apiServerReady === "function") await apiServerReady();
    const res = await fetch((window.API_BASE || "") + "/api/backup/download", {
      headers: { Authorization: "Bearer " + apiToken(), "ngrok-skip-browser-warning": "true" },
      cache: "no-store",
    });
    if (!res.ok) {
      let msg = res.status + " " + res.statusText;
      try {
        const j = await res.json();
        if (j && j.error) msg = j.error;
      } catch (_) {}
      throw new Error(msg);
    }
    const buf = await res.arrayBuffer();
    await verifyBackupFile(buf);
    const named = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "");
    const name = named ? named[1] : "conde-labak-backup.sql";
    const url = URL.createObjectURL(new Blob([buf], { type: "application/sql" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    showToast(`Backup saved: ${name} (${backupSize(buf.byteLength)}). Move it to the backup drive.`, "<i data-icon=download></i>");
  } catch (e) {
    showToast("Backup failed: " + e.message, "<i data-icon=triangle-alert></i>");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = label;
      if (typeof hydrateIcons === "function") hydrateIcons(btn);
    }
    // The server writes its record once the last byte has gone; give it a
    // moment before reading it back.
    setTimeout(loadBackupStatus, 800);
  }
}

function archiveEscapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = String(str ?? "");
  return div.innerHTML;
}

// ── Deleted GIS map buildings (their own archive/restore path) ────────────────
// The archive list lives in the shared DB (archive table) so every device sees
// the same recycle bin. Pull it, reconcile the localStorage snapshot, repaint.
//
// Reconciled through gisMergeServerArchive rather than overwritten outright:
// overwriting would drop a deletion this browser made while the API was
// unreachable, which is the one thing the local copy knows and the server does
// not. Everything else the server says is taken as final — including that a
// snapshot it no longer lists has been purged, restored or deleted for good.
async function syncArchivedBuildingsFromServer() {
  if (typeof apiGet !== "function") return;
  try {
    const rows = await apiGet("/api/gis/archive");
    if (typeof gisMergeServerArchive === "function")
      await gisMergeServerArchive(rows);
    else gisSaveJSON(GIS_ARCHIVED_BUILDINGS_KEY, rows);
    repaintArchivedBuildingsList();
  } catch (e) {
    /* offline — the local snapshot stays */
  }
}

function repaintArchivedBuildingsList() {
  const el = document.getElementById("archived-buildings-list");
  if (!el) return;
  el.innerHTML = renderArchivedBuildingsList();
  if (typeof hydrateIcons === "function") hydrateIcons(el);
}

function renderArchivedBuildingsList() {
  const archived = typeof gisLoadArchivedBuildings === "function" ? gisLoadArchivedBuildings() : [];
  if (!archived.length) {
    return `<div class="resident-empty">No deleted map buildings to restore.</div>`;
  }
  // Newest deletion first, then paged like every other list.
  const page = paginate(
    "archive-buildings",
    archived.slice().reverse(),
    repaintArchivedBuildingsList,
    null,
    "#archived-buildings-list"
  );
  return page.items
    .map((entry) => {
      const name = entry.tag?.name || "Untagged Building";
      const catMeta =
        typeof gisTagDisplayMeta === "function" && typeof gisNormalizeBuildingTag === "function"
          ? gisTagDisplayMeta(gisNormalizeBuildingTag(entry.tag))
          : null;
      const when = new Date(entry.archivedAt).toLocaleString();
      const countdown = archiveCountdown(entry.purgeAfter);
      return `
        <div class="archive-card">
          <div class="archive-icon"><i data-icon="building"></i></div>
          <div class="archive-meta">
            <div class="archive-name">${archiveEscapeHtml(name)}</div>
            <div class="archive-info">${catMeta ? archiveEscapeHtml(catMeta.label) + " · " : ""}Deleted ${when}</div>
            ${
              countdown
                ? `<div class="archive-timer archive-timer-${countdown.tone}">
                     <i data-icon="clock"></i> ${archiveEscapeHtml(countdown.text)}
                   </div>`
                : ""
            }
          </div>
          <div class="archive-actions">
            <button class="btn btn-sm btn-outline" onclick="restoreArchivedBuildingFromArchive('${entry.id}')"><i data-icon="refresh"></i> Restore</button>
          </div>
        </div>`;
    })
    .join("") + page.html;
}

function restoreArchivedBuildingFromArchive(id) {
  if (typeof gisRestoreArchivedBuilding === "function" && gisRestoreArchivedBuilding(id)) {
    if (typeof showToast === "function") showToast("Building restored", "<i data-icon=building></i>");
    repaintArchivedBuildingsList();
  }
}
