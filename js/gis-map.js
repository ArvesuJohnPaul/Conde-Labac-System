// =====================================================
// CONDE LABAK GIS SYSTEM — CUSTOM GEOJSON MAP ENGINE
// Renders the barangay boundary + buildings/roads/water/vegetation
// as inline SVG, with tools to draw new buildings, roads, vegetation,
// construction, and hazard-zone areas. No external map tiles/libraries.
// =====================================================

const GIS_DATA_PREFIX = location.pathname.includes("/pages/") ? "../data/" : "data/";

// Base layers are served from PostGIS (/api/gis/layers/*, populated by
// server/import-base-layers.js). The static data/*.geojson files remain as a
// fallback so the map still renders when the API is unreachable (e.g. the
// GitHub Pages demo with the tunnel down).
const GIS_BOUNDARY_URL =
  window.GIS_BOUNDARY_URL_OVERRIDE || GIS_DATA_PREFIX + "conde-labak-boundary.geojson";
// A "Use my location" fix less precise than this (the browser's own accuracy
// radius, in metres) is still pinned, but the reporter is told to check it.
const GIS_LOCATE_ROUGH_M = 50;
const GIS_BUILDINGS_URL =
  window.GIS_BUILDINGS_URL_OVERRIDE || GIS_DATA_PREFIX + "conde-labak-buildings.geojson";
const GIS_ROADS_URL =
  window.GIS_ROADS_URL_OVERRIDE || GIS_DATA_PREFIX + "conde-labak-roads.geojson";
const GIS_WATER_URL =
  window.GIS_WATER_URL_OVERRIDE || GIS_DATA_PREFIX + "conde-labak-water.geojson";
const GIS_VEGETATION_URL =
  window.GIS_VEGETATION_URL_OVERRIDE || GIS_DATA_PREFIX + "conde-labak-vegetation.geojson";

// Fetches one base layer: PostGIS first, static file second. Returns null when
// both fail (callers already treat a null layer as "unavailable"). Plain fetch
// rather than apiGet — most map pages don't load js/api.js. window.API_BASE is
// set by api-config.js where present; same-origin otherwise (the Express
// server serves the site, so a relative /api path works in local dev).
async function gisFetchBaseLayer(apiName, staticUrl, label) {
  try {
    // The base layers are public, but this is the one API call that does not
    // go through js/api.js — so it carries the session token itself, where
    // there is one, and no request leaves a signed-in page anonymously.
    const token = typeof apiToken === "function" ? apiToken() : "";
    const res = await fetch((window.API_BASE || "") + "/api/gis/layers/" + apiName, {
      headers: token ? { Authorization: "Bearer " + token } : {},
    });
    if (res.ok) {
      const fc = await res.json();
      if (fc && Array.isArray(fc.features) && fc.features.length) return fc;
    }
    console.warn(`[gis-map] ${label}: API gave no features, using static file`);
  } catch (e) {
    console.warn(`[gis-map] ${label}: API unavailable, using static file`, e);
  }
  try {
    const res = await fetch(staticUrl);
    return await res.json();
  } catch (e) {
    console.warn(`[gis-map] ${label} layer unavailable`, e);
    return null;
  }
}

// ───────── Icon system ─────────
// Small hand-authored stroke-icon set (24x24, currentColor) so the map UI
// doesn't depend on emoji glyphs (inconsistent rendering across platforms)
// or an external icon font/CDN. Referenced by name everywhere an emoji used
// to be hardcoded; `gisIcon()` inlines the matching <svg>.
const GIS_ICON_PATHS = {
  home: '<path d="M4 11.5 12 4l8 7.5"/><path d="M6 10v9a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-9"/><path d="M10 20v-6h4v6"/>',
  senior: '<circle cx="12" cy="6" r="2.6"/><path d="M12 10c-2.5 0-4 1.6-4 4v2h2.2l.6 5h2.4l.6-5H16v-2c0-2.4-1.5-4-4-4Z"/><path d="M8.5 15 6 17"/>',
  wheelchair: '<circle cx="9" cy="5" r="1.6"/><path d="M9 8v5l3.5 2.5"/><path d="M9 11h4.5"/><path d="M12.5 13.5 15 19h3"/><path d="M6.5 13a5 5 0 1 0 8 5.8"/>',
  family: '<circle cx="8.5" cy="7" r="2.2"/><circle cx="16" cy="8.5" r="1.8"/><path d="M4 19v-1.5A4 4 0 0 1 8.5 13a4 4 0 0 1 4 3.2"/><path d="M13 19v-1a3.2 3.2 0 0 1 6 0v1"/>',
  wheat: '<path d="M12 21V6"/><path d="M12 8c-2 0-3-1.4-3-3.2C10.6 4.8 12 6 12 8Z"/><path d="M12 8c2 0 3-1.4 3-3.2C13.4 4.8 12 6 12 8Z"/><path d="M12 12c-2 0-3-1.4-3-3.2 1.6 0 3 1.2 3 3.2Z"/><path d="M12 12c2 0 3-1.4 3-3.2-1.6 0-3 1.2-3 3.2Z"/><path d="M12 16c-2 0-3-1.4-3-3.2 1.6 0 3 1.2 3 3.2Z"/><path d="M12 16c2 0 3-1.4 3-3.2-1.6 0-3 1.2-3 3.2Z"/>',
  orchard: '<circle cx="12" cy="9" r="4.2"/><path d="M12 4.6V3"/><path d="M12 13v8"/>',
  tree: '<path d="M12 3 7.5 10h2.2L6 16h4.6v5h2.8v-5H18l-3.7-6h2.2Z"/>',
  grass: '<path d="M6 20c0-4 1-7 2-9"/><path d="M12 20c0-5 0-9-1-11"/><path d="M18 20c0-4-1-7-2-9"/>',
  barn: '<path d="M3 11 12 5l9 6"/><path d="M5 10.5V20h14v-9.5"/><path d="M12 20v-6h-2.4v6"/><path d="M12 14h2.4v6"/>',
  droplet: '<path d="M12 3s6 6.6 6 11a6 6 0 1 1-12 0c0-4.4 6-11 6-11Z"/>',
  waves: '<path d="M3 9c1.5-1.4 3-1.4 4.5 0s3 1.4 4.5 0 3-1.4 4.5 0 3 1.4 4.5 0"/><path d="M3 15c1.5-1.4 3-1.4 4.5 0s3 1.4 4.5 0 3-1.4 4.5 0 3 1.4 4.5 0"/>',
  mountain: '<path d="M3 19 9.5 8l3 4.8L15.5 9 21 19Z"/><path d="M8 19l3.5-5.7"/>',
  flame: '<path d="M12 3s-1 2.6-3 4.6C7 9.6 6 11.5 6 13.5A6 6 0 0 0 18 13.5c0-2-1.3-3.4-2.2-4.4.3 1.6-.2 2.6-1 3-.2-2.4-1.3-4-2.8-9.1Z"/>',
  warningTriangle: '<path d="M12 4 3 20h18Z"/><path d="M12 10.5v3.8"/><circle cx="12" cy="17" r="0.9" fill="currentColor" stroke="none"/>',
  car: '<path d="M4 16v-3.2L6 8.5A2 2 0 0 1 7.8 7.3h8.4A2 2 0 0 1 18 8.5l2 4.3V16"/><path d="M4 16h16v2.4a1 1 0 0 1-1 1h-1.4a1 1 0 0 1-1-1V17H7.4v1.4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z"/><circle cx="8" cy="16" r="1.3"/><circle cx="16" cy="16" r="1.3"/>',
  medical: '<rect x="3.5" y="6" width="17" height="13" rx="1.6"/><path d="M12 9.5v6"/><path d="M9 12.5h6"/><path d="M8 6V4.6A1.6 1.6 0 0 1 9.6 3h4.8A1.6 1.6 0 0 1 16 4.6V6"/>',
  fist: '<path d="M7 11V8.6a1.6 1.6 0 1 1 3.2 0V11"/><path d="M10.2 10.6V7.8a1.6 1.6 0 1 1 3.2 0v2.8"/><path d="M13.4 10.8V8.2a1.6 1.6 0 1 1 3.2 0v5.4"/><path d="M6.8 12 5 13.6c-.6.6-.6 1.8 0 2.6l2 2.4c.7.9 1.8 1.4 3 1.4h3.6c2 0 3.6-1.6 3.6-3.6v-3.6"/>',
  siren: '<path d="M5 20v-5.5A7 7 0 0 1 12 7.5a7 7 0 0 1 7 7V20Z"/><path d="M12 7.5V5"/><path d="M8.5 6 7.3 4"/><path d="M15.5 6l1.2-2"/><path d="M4 20h16"/>',
  alertCircle: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v5"/><circle cx="12" cy="16" r="0.9" fill="currentColor" stroke="none"/>',
  cone: '<path d="M12 4 8 18h8Z"/><path d="M6.5 20h11"/><path d="M9.4 11.5h5.2"/><path d="M8.4 15h7.2"/>',
  road: '<path d="M9 3 6 21"/><path d="M15 3l3 18"/><path d="M12 4v2.2M12 9.5v2.2M12 15v2.2"/>',
  building: '<rect x="5" y="3.5" width="14" height="17" rx="1"/><path d="M8.5 7.5h1.6M13.9 7.5h1.6M8.5 11.5h1.6M13.9 11.5h1.6M8.5 15.5h1.6M13.9 15.5h1.6"/><path d="M10.4 20.5v-3.2h3.2v3.2"/>',
  edit: '<path d="M4 20h16"/><path d="m6 16.6 9.4-9.4 2.4 2.4L8.4 19H6Z"/><path d="m14.4 5.2 2.4-2.4 2.4 2.4-2.4 2.4Z"/>',
  trash: '<path d="M5 6.5h14"/><path d="M9 6.5V4.8A1.3 1.3 0 0 1 10.3 3.5h3.4A1.3 1.3 0 0 1 15 4.8v1.7"/><path d="m6.5 6.5.9 12a1.5 1.5 0 0 0 1.5 1.4h6.2a1.5 1.5 0 0 0 1.5-1.4l.9-12"/><path d="M10 10.5v6M14 10.5v6"/>',
  pin: '<path d="M12 21s7-6.5 7-11.6A7 7 0 0 0 5 9.4C5 14.5 12 21 12 21Z"/><circle cx="12" cy="9.4" r="2.4"/>',
  heart: '<path d="M12 20S5 15.4 5 10.6C5 8 7 6.2 9.2 6.2c1.2 0 2.2.6 2.8 1.5.6-.9 1.6-1.5 2.8-1.5C17 6.2 19 8 19 10.6 19 15.4 12 20 12 20Z"/>',
  coins: '<ellipse cx="12" cy="6.8" rx="6" ry="2.6"/><path d="M6 6.8v4.1c0 1.4 2.7 2.6 6 2.6s6-1.2 6-2.6V6.8"/><path d="M6 10.9v4.1c0 1.4 2.7 2.6 6 2.6s6-1.2 6-2.6v-4.1"/>',
  plane: '<path d="M12 3.6c.6 0 1 .5 1 1.1v4.1l6 3.5v1.8l-6-1.9v3.8l2.2 1.6v1.3L12 18.3l-3.2.6v-1.3l2.2-1.6v-3.8l-6 1.9v-1.8l6-3.5V4.7c0-.6.4-1.1 1-1.1Z"/>',
  check: '<path d="M4.5 12.5 9.5 17.5 19.5 6.5"/>',
  cancelX: '<path d="M5 5 19 19"/><path d="M19 5 5 19"/>',
  layers: '<path d="M12 3 3 8l9 5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>',
  landmark: '<path d="M4 21h16"/><path d="M5 21V10.5"/><path d="M19 21V10.5"/><path d="M3 10.5 12 4l9 6.5Z"/><path d="M8.5 10.5V21M12 10.5V21M15.5 10.5V21"/>',
  plusClinic: '<rect x="4" y="4" width="16" height="16" rx="2.4"/><path d="M12 8v8M8 12h8"/>',
  refresh: '<path d="M4 12a8 8 0 0 1 13.7-5.7L20 8.5"/><path d="M20 4v4.5h-4.5"/><path d="M20 12a8 8 0 0 1-13.7 5.7L4 15.5"/><path d="M4 20v-4.5h4.5"/>',
  scissors: '<circle cx="6.5" cy="6.5" r="2"/><circle cx="6.5" cy="17.5" r="2"/><path d="M8 8l11 8M8 16 19 8"/>',
  zoomIn: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M10.5 7.5v6M7.5 10.5h6"/><path d="m20 20-4.4-4.4"/>',
  zoomOut: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M7.5 10.5h6"/><path d="m20 20-4.4-4.4"/>',
  toggleEye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  eyeOff: '<path d="M3.5 3.5 20.5 20.5"/><path d="M10.4 5.7c.5-.1 1-.2 1.6-.2 6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.8 3.6"/><path d="M6.6 6.7C4 8.4 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.3-1.1"/><path d="M10 10a2.6 2.6 0 0 0 3.9 3.5"/>',
  fileText: '<path d="M14 3.5H7.5A1.5 1.5 0 0 0 6 5v14a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 18 19V7.5Z"/><path d="M14 3.5v4h4"/><path d="M9 12h6M9 15.5h6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.4-4.4"/>',
  ruler: '<path d="M4 15.5 15.5 4l4.5 4.5L8.5 20Z"/><path d="m9.5 10.5 1.5 1.5"/><path d="m12 8 1.5 1.5"/><path d="m14.5 5.5 1.5 1.5"/>',
  square: '<rect x="4.5" y="4.5" width="15" height="15" rx="1.2"/>',
  rotate: '<path d="M4 12a8 8 0 1 1 2.3 5.6"/><path d="M4 20v-4.5h4.5"/>',
  // Report-type glyphs, one per incident type.
  volume: '<path d="M11 5 6.5 9H3.5v6h3L11 19Z"/><path d="M14.5 8.5a5 5 0 0 1 0 7"/><path d="M17.5 6a9 9 0 0 1 0 12"/>',
  // Property Dispute — a land parcel split down the middle by a contested
  // boundary. It replaces a gavel, which said "court" rather than "land" and
  // whose crossed mallet, block and handle collapsed into an unreadable knot
  // of diagonals at map-pin size. Two shapes, both large: the plot, and the
  // break through it.
  landDispute:
    '<rect x="3.5" y="6.5" width="17" height="11" rx="1.4"/><polyline points="12 6.5 13.5 8.7 10.5 10.9 13.5 13.1 10.5 15.3 12 17.5"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-4 0v5"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 0 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
  shield: '<path d="M12 21c-4.4-1.5-7.5-4.6-7.5-9.5V6L12 3.5 19.5 6v5.5c0 4.9-3.1 8-7.5 9.5Z"/>',
  paintRoller: '<rect x="3.5" y="3.5" width="14" height="5" rx="1.2"/><path d="M17.5 6h2a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-8a1 1 0 0 0-1 1v2"/><rect x="9" y="14" width="3" height="6.5" rx="1"/>',
  exclamation: '<path d="M12 4.5v10"/><circle cx="12" cy="18.5" r="1" fill="currentColor" stroke="none"/>',
};

function gisIcon(name, cls) {
  const inner = GIS_ICON_PATHS[name];
  if (!inner) return "";
  return `<svg class="gis-icon${cls ? " " + cls : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

// ───────── Category / type dictionaries ─────────
// Keys match the filter buttons already in index.html / pages/*.html.
// Buildings are tagged with a *type* (what kind of structure it is); when the
// type is a household, an optional *sub-category* records the vulnerable
// classification it belongs to. The plural "households" key is kept so
// existing CSS classes, filter values, and legend dots stay valid.
// The colours are pastel on purpose: they are a FILL for a whole building on a
// pale street map, not a badge on a white panel, and a saturated fill at that
// size turns a street of tagged buildings into a stained-glass window. Each one
// is mirrored by a .gis-building-cat-* fill and a .gis-dot-* swatch in
// css/gis.css — change one, change all three.
const GIS_BUILDING_TYPE_META = {
  government: { label: "Government Building", icon: "landmark", color: "#e9c6a4" },
  business: { label: "Business", icon: "building", color: "#a8d5d8" },
  households: { label: "Household", icon: "home", color: "#6d93dd" },
};

// Household classification — which priority groups live in a tagged household.
// Never picked by hand: it is read off the residents attached to the household
// (see gisLoadHouseholdMembers). It colours the whole building, and drives the
// Classification filter and its legend column.
//
// ORDER MATTERS. It is the priority order the server sorts a household's
// classifications by (routes/households.js), and a household that is several of
// these at once is painted in the colour of the FIRST one it holds — a senior
// and a solo parent under one roof reads as senior. Nothing is lost by that:
// the building's popup names every classification the household holds.
const GIS_HOUSEHOLD_SUBCAT_META = {
  seniors: { label: "Senior Citizen", icon: "senior", color: "#f3c98b" },
  pwd: { label: "PWD", icon: "wheelchair", color: "#c6b6ec" },
  "solo-parent": { label: "Solo Parent", icon: "family", color: "#f3b1cc" },
  indigent: { label: "Indigent Family", icon: "heart", color: "#9ed9c8" },
  // Colours chosen by perceptual distance, not by eye: every other fill on
  // this map (the four above, the three building types, and the vegetation /
  // land / water / untagged-building ground) was measured in CIELAB and these
  // two sit furthest from all of it. The first coral tried for OFW was only
  // dE 15.7 from Solo Parent pink -- below the dE 23.9 the tightest existing
  // pair already sits at -- which is how two classifications end up looking
  // like one.
  "4ps": { label: "4Ps Beneficiary", icon: "coins", color: "#86c97a" },
  ofw: { label: "OFW", icon: "plane", color: "#f09a7a" },
};

const GIS_VEGETATION_KIND_META = {
  farmland: { label: "Farmland", icon: "wheat" },
  orchard: { label: "Orchard", icon: "orchard" },
  wood: { label: "Forest / Wood", icon: "tree" },
  meadow: { label: "Meadow", icon: "grass" },
  farmyard: { label: "Farmyard", icon: "barn" },
};

const GIS_HAZARD_TYPE_META = {
  flood: { label: "Flood Zone", icon: "waves", color: "#3b82f6" },
  landslide: { label: "Landslide Risk", icon: "mountain", color: "#b45309" },
  fire: { label: "Fire Risk", icon: "flame", color: "#ef4444" },
  other: { label: "Other Hazard", icon: "warningTriangle", color: "#eab308" },
};
// Radius (in local map units, out of the 0..1000 viewBox) of a hazard "ping" —
// scales naturally with zoom like any other area feature on the map.
const GIS_HAZARD_PING_RADIUS = 35;

const GIS_ACCIDENT_TYPE_META = {
  vehicular: { label: "Vehicular Accident", icon: "car" },
  fire: { label: "Fire Incident", icon: "flame" },
  medical: { label: "Medical Emergency", icon: "medical" },
  altercation: { label: "Physical Altercation", icon: "fist" },
  crime: { label: "Crime / Theft", icon: "siren" },
  other: { label: "Other Incident", icon: "alertCircle" },
};
// Width (local map units) of an accident marker, divided by zoom at render time
// so the marker stays a constant, legible size on screen.
const GIS_ACCIDENT_ICON_SIZE = 38;

// ───────── Map pins ─────────
// Every pin on the map — a community report, an accident marker, the
// pick-a-location marker in the incident modal — is this one teardrop, drawn
// in a 24-wide box with its TIP at (12, 33.5) so the pin points at the exact
// spot it marks rather than hovering over it. The head is a circle of radius
// 11 centred at (12, 12.6); a glyph scaled to 58% sits in it, knocked out in
// white with nothing behind it.
const GIS_PIN_PATH =
  "M12 33.5s11-12.9 11-20.9a11 11 0 1 0-22 0c0 8 11 20.9 11 20.9Z";
// Height of that box, in the same units — what the tip-anchored transform and
// the on-screen size both work from.
const GIS_PIN_BOX_H = 34;

// The markup inside one pin group. `inner` is whatever belongs at the centre of
// the head (a type glyph, or the pick marker's plain dot), and `placing` adds
// the ripple that is knocked out of the ground as the pin lands.
function gisPinInnerHtml(inner, placing) {
  return (
    (placing ? `<circle class="gis-pin-ripple" cx="12" cy="32" r="4"></circle>` : "") +
    `<g class="gis-pin-anim">` +
    `<ellipse class="gis-pin-shadow" cx="12" cy="32.8" rx="4.4" ry="1.7"></ellipse>` +
    `<path class="gis-pin-body" d="${GIS_PIN_PATH}"></path>` +
    inner +
    `</g>`
  );
}

// A type glyph, centred in the pin's head.
function gisPinGlyphHtml(iconName) {
  const glyph = GIS_ICON_PATHS[iconName] || GIS_ICON_PATHS.alertCircle;
  return `<g class="gis-pin-glyph" transform="translate(12 12.6) scale(0.58) translate(-12 -12)">${glyph}</g>`;
}

// Where a pin of on-screen width `size` has to be drawn for its tip to land on
// the map point (x, y).
function gisPinTransform(x, y, size) {
  return `translate(${x - size / 2} ${y - (size * GIS_PIN_BOX_H) / 24}) scale(${size / 24})`;
}

// Incident / concern reports — the single combined "blotter report" model
// (concern reporting and blotter reporting were merged). Pins are placed from
// the "File an Incident" modal's embedded map (see js/incident-report.js) and
// stored via gisAddCommunityReport; the same records drive the map pins, the
// GIS "Recent Community Reports" feed, and the Blotter page.
//
// `interpersonal: true` types involve another party, so the incident modal
// reveals the Respondent/Subject and Witness Names fields only for those.
// Includes the former staff-only "accident marker" types (vehicular / fire /
// medical) — accident pings and community reports are ONE pin type now, and
// each pin carries its type's icon.
const GIS_REPORT_TYPE_META = {
  noise: { label: "Noise Complaint", icon: "volume", interpersonal: false },
  dispute: { label: "Property Dispute", icon: "landDispute", interpersonal: true },
  altercation: { label: "Physical Altercation", icon: "hand", interpersonal: true },
  theft: { label: "Theft / Robbery", icon: "shield", interpersonal: true },
  vandalism: { label: "Vandalism", icon: "paintRoller", interpersonal: false },
  domestic: { label: "Domestic Disturbance", icon: "home", interpersonal: true },
  flooding: { label: "Flooding / Natural Hazard", icon: "waves", interpersonal: false },
  vehicular: { label: "Vehicular Accident", icon: "car", interpersonal: false },
  fire: { label: "Fire Incident", icon: "flame", interpersonal: false },
  medical: { label: "Medical Emergency", icon: "medical", interpersonal: false },
  other: { label: "Other", icon: "exclamation", interpersonal: false },
};
const GIS_REPORT_ICON_SIZE = 40;

// ───────── Front-page pins ─────────
// Which kinds of incident pin the public front-page map leaves off, as set
// from "Pin Settings" beside Report Incident on the MIS map
// (GET / PUT /api/gis/public-pins). null until read. Only anonymous embeds —
// the front page and its incident form's pick map — apply it; staff maps
// always show every pin. The server already leaves hidden kinds out of what a
// visitor is sent; this covers a browser whose cached copy of the reports came
// from a staff session.
let gisPublicPinsHidden = null;
let gisPublicPinsPromise = null;

function gisLoadPublicPins(force) {
  if (gisPublicPinsPromise && !force) return gisPublicPinsPromise;
  if (typeof apiGet !== "function") {
    gisPublicPinsHidden = gisPublicPinsHidden || [];
    return Promise.resolve(gisPublicPinsHidden);
  }
  gisPublicPinsPromise = apiGet("/api/gis/public-pins")
    .then((r) => {
      gisPublicPinsHidden = r && Array.isArray(r.hidden) ? r.hidden.slice() : [];
      return gisPublicPinsHidden;
    })
    .catch(() => {
      // Unreadable: keep whatever was known, and let the next call try again.
      gisPublicPinsPromise = null;
      gisPublicPinsHidden = gisPublicPinsHidden || [];
      return gisPublicPinsHidden;
    });
  return gisPublicPinsPromise;
}

// ───────── Report-density heat map ─────────
// Answers "where do incidents keep happening?", which a list of pins cannot:
// twenty pins on one corner look like twenty pins anywhere else once they
// overlap. Reports are binned onto a fixed grid in LOCAL map units (the
// 0..1000 viewBox), each cell is filled on a warm ramp scaled to the busiest
// cell, and the whole layer is blurred as one group so neighbouring cells melt
// into a single cloud. Because the layer lives inside the zoom transform, the
// cloud is anchored to the ground — it pans and scales with the barangay
// rather than floating over it.
//
// Grid resolution is a judgement call: too fine and every report is its own
// island, too coarse and the whole barangay is one blob. 22 units ≈ a 45×45
// grid, which lands about one cell per street block at this barangay's size.
const GIS_HEAT_CELL = 22;
// Blur radius, also in local units. Roughly one cell — enough to erase the
// grid, not so much that a hotspot drifts off the street it happened on.
const GIS_HEAT_BLUR = 17;

// Amber → red. Sequential (not a rainbow) so "more" always reads as "hotter",
// and it stays legible for the red-green colour blind.
// Single-hue red ramp: every blob is painted in one red and overlap carries
// the density.
//
// The old ramp started at yellow and ran through orange to red. Two problems:
// a pale yellow cell read as "safe//nothing here" rather than "one report",
// and hue-shifting implies a change of KIND when the only thing changing is
// COUNT. One hue getting deeper says "more of the same thing", which is what
// the number actually means.
const GIS_HEAT_STOPS = [
  [0.0, [254, 202, 202]],
  [0.35, [248, 113, 113]],
  [0.65, [239, 68, 68]],
  [1.0, [127, 29, 29]],
];

// t is 0..1 — the cell's count as a fraction of the busiest cell.
function gisHeatColor(t) {
  const x = Math.max(0, Math.min(1, t));
  for (let i = 1; i < GIS_HEAT_STOPS.length; i++) {
    const [t1, c1] = GIS_HEAT_STOPS[i];
    if (x > t1 && i < GIS_HEAT_STOPS.length - 1) continue;
    const [t0, c0] = GIS_HEAT_STOPS[i - 1];
    const k = t1 === t0 ? 0 : (x - t0) / (t1 - t0);
    const mix = c0.map((v, j) => Math.round(v + (c1[j] - v) * k));
    return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
  }
  return `rgb(${GIS_HEAT_STOPS[0][1].join(", ")})`;
}

// The CSS gradient for a legend bar, built from the same stops so the key can
// never drift from the map.
function gisHeatGradientCss() {
  return (
    "linear-gradient(90deg, " +
    GIS_HEAT_STOPS.map(([t, c]) => `rgb(${c.join(", ")}) ${Math.round(t * 100)}%`).join(", ") +
    ")"
  );
}

// The map opens fitted so the barangay boundary nearly touches the container
// edges (GIS_FIT_MARGIN of the available space). That fitted view is also the
// hard limit: zooming out past it and panning beyond its edges are blocked
// (GIS_MIN_ZOOM_FACTOR of the fit zoom, plus the pan clamp in applyTransform),
// so the map stays anchored to the barangay and its immediate context.
const GIS_FIT_MARGIN = 0.97;
const GIS_MIN_ZOOM_FACTOR = 1;

const GIS_CONSTRUCTION_STATUS_META = {
  planned: { label: "Planned" },
  ongoing: { label: "Ongoing" },
  completed: { label: "Completed" },
};

// Three-tier road classification — OSM highway tags get mapped onto these
// same three so custom-drawn and imported roads share one visual language.
const GIS_ROAD_TYPE_META = {
  major: { label: "Major Road", color: "#64748b" },
  local: { label: "Local Road", color: "#94a3b8" },
  service: { label: "Service Road", color: "#cbd5e1" },
};

function gisRoadTypeForHighway(highway) {
  if (["tertiary", "secondary", "primary", "trunk", "motorway"].includes(highway)) return "major";
  if (highway === "service") return "service";
  return "local";
}

// ───────── Storage ─────────
const GIS_BUILDING_TAGS_KEY = "gis_building_tags";
const GIS_CUSTOM_BUILDINGS_KEY = "gis_custom_buildings";
const GIS_CUSTOM_ROADS_KEY = "gis_custom_roads";
const GIS_CUSTOM_VEGETATION_KEY = "gis_custom_vegetation";
const GIS_CUSTOM_CONSTRUCTION_KEY = "gis_custom_construction";
const GIS_HAZARD_ZONES_KEY = "gis_hazard_zones";
const GIS_ACCIDENTS_KEY = "gis_accidents";
const GIS_DELETED_BUILDINGS_KEY = "gis_deleted_buildings";
// Base-layer buildings staff have moved / reshaped / rotated: { id: ring }.
// The base layer's own geometry is left alone (import-base-layers.js refreshes
// it from the geojson), so a correction is kept as a delta and drawn instead of
// the original — the same arrangement as the tombstone list above.
const GIS_BUILDING_GEOMS_KEY = "gis_building_geoms";
const GIS_ARCHIVED_BUILDINGS_KEY = "gis_archived_buildings";
const GIS_VEGETATION_CUTS_KEY = "gis_vegetation_cuts";
const GIS_COMMUNITY_REPORTS_KEY = "gis_community_reports";

// Whether the map draws what lies past the barangay border — a viewer's
// preference, remembered per browser the way the GIS page's panel state is.
// Only embeds that carry the toggle read it (see `viewTools` in gisCreateMap):
// a map with no button to bring the surroundings back must never start with
// them hidden.
const GIS_SHOW_OUTSIDE_KEY = "ibmdss.gisShowOutside";
function gisReadShowOutside() {
  try {
    return localStorage.getItem(GIS_SHOW_OUTSIDE_KEY) !== "0";
  } catch (e) {
    return true;
  }
}
function gisWriteShowOutside(show) {
  try {
    localStorage.setItem(GIS_SHOW_OUTSIDE_KEY, show ? "1" : "0");
  } catch (e) {
    /* a failed write only costs the preference next visit */
  }
}

const gisInstances = {};
let gisDefsCounter = 0;

function gisLoadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

function gisSaveJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function gisNewId(prefix) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

// Building tags ({name, type, subcat, notes, groupId?}), keyed by building id
// (OSM way id or custom id). groupId links buildings tagged together via
// group tagging: hovering one highlights the rest, editing one updates all.
// Older saves used a single {category} field (households/seniors/pwd/4ps);
// normalize those into the type + sub-category shape wherever they surface —
// on every read, once as a write-back at init, and when restoring archived
// buildings whose snapshots predate the new shape.
function gisNormalizeBuildingTag(tag) {
  if (!tag || tag.type !== undefined) return tag;
  const cat = tag.category || "";
  const isSubcat = Object.prototype.hasOwnProperty.call(GIS_HOUSEHOLD_SUBCAT_META, cat);
  return {
    name: tag.name || "",
    type: cat ? "households" : "",
    subcat: isSubcat ? cat : "",
    notes: tag.notes || "",
  };
}

function gisMigrateBuildingTags() {
  const raw = gisLoadJSON(GIS_BUILDING_TAGS_KEY, {});
  let changed = false;
  Object.keys(raw).forEach((id) => {
    const normalized = gisNormalizeBuildingTag(raw[id]);
    if (normalized !== raw[id]) {
      raw[id] = normalized;
      changed = true;
    }
  });
  if (changed) gisSaveJSON(GIS_BUILDING_TAGS_KEY, raw);
}

// Display icon/label for a tag: the sub-category wins for the icon (a senior
// household reads better as the senior glyph), and the label spells out both,
// e.g. "Household · Senior Citizen".
function gisTagDisplayMeta(tag) {
  const typeMeta = tag?.type ? GIS_BUILDING_TYPE_META[tag.type] : null;
  const subMeta = tag?.subcat ? GIS_HOUSEHOLD_SUBCAT_META[tag.subcat] : null;
  if (!typeMeta) return null;
  return {
    icon: subMeta ? subMeta.icon : typeMeta.icon,
    label: subMeta ? `${typeMeta.label} · ${subMeta.label}` : typeMeta.label,
  };
}

function gisLoadBuildingTags() {
  const tags = gisLoadJSON(GIS_BUILDING_TAGS_KEY, {});
  Object.keys(tags).forEach((id) => {
    tags[id] = gisNormalizeBuildingTag(tags[id]);
  });
  return tags;
}
// Household names are unique across the barangay.
//
// The name IS the household's identity everywhere outside the map — it is the
// only thing the resident form's Household dropdown, the certificate templates
// and the household reports show — so two houses both called "Bahay ni Shane"
// are two options a clerk cannot tell apart, and attaching a resident to the
// wrong one is invisible until someone audits it. Uniqueness is enforced here
// (so the tag form can say so before saving) and again in the API (so it holds
// for every client and every device).
//
// Case- and whitespace-insensitive: "bahay ni shane" is the same household as
// "Bahay Ni Shane". Only households are compared — two schools may share a
// name, and a household never collides with a school.
//
// `excludeIds` are the buildings being saved right now (a group tag writes
// several at once) and `groupId` the group they belong to: a household never
// conflicts with itself, however many footprints it covers.
function gisHouseholdNameKey(name) {
  return String(name || "").trim().replace(/\s+/g, " ").toLowerCase();
}
function gisFindHouseholdNameConflict(name, excludeIds, groupId) {
  const key = gisHouseholdNameKey(name);
  if (!key) return null;
  const skip = new Set((excludeIds || []).map(String));
  const tags = gisLoadBuildingTags();
  const hit = Object.keys(tags).find((id) => {
    const t = tags[id];
    if (!t || t.type !== "households") return false;
    if (skip.has(String(id))) return false;
    if (groupId && t.groupId === groupId) return false;
    return gisHouseholdNameKey(t.name) === key;
  });
  return hit ? { id: hit, tag: tags[hit] } : null;
}

// groupKeys (optional) is every building the current save is writing to. It is
// passed straight to the API so the server's household-name check knows which
// rows are about to be rewritten: a group tag is N separate PUTs that land in
// any order, and without it the second one to arrive sees the first building
// still holding the name under its OLD tag and rejects a name the household
// already owns.
function gisSaveBuildingTag(buildingId, tag, groupKeys) {
  const tags = gisLoadBuildingTags();
  tags[buildingId] = tag;
  gisSaveJSON(GIS_BUILDING_TAGS_KEY, tags);
  gisPushBuildingTag(buildingId, tag, groupKeys);
}
function gisClearBuildingTag(buildingId) {
  const tags = gisLoadBuildingTags();
  delete tags[buildingId];
  gisSaveJSON(GIS_BUILDING_TAGS_KEY, tags);
  // Mirror the removal into the shared DB so other browsers drop it too
  // (temp-id buildings never reached the DB, so there's nothing to remove).
  if (typeof apiDelete === "function" && gisIsServerBuildingKey(buildingId))
    apiDelete("/api/gis/building-tags/" + encodeURIComponent(buildingId)).catch(() => {});
}

// Takes the tag off a building that is STAYING on the map. Not the same as
// gisClearBuildingTag(), which is the tag half of deleting the building: its
// DELETE drops the whole row, and for a base-layer building the row is where
// the footprint's geometry lives, so the outline would vanish for everyone.
// Writing an empty tag instead nulls the tag columns and leaves the row —
// after which /api/gis/state stops listing it and it is no longer a household.
function gisUntagBuilding(buildingId) {
  const tags = gisLoadBuildingTags();
  delete tags[buildingId];
  gisSaveJSON(GIS_BUILDING_TAGS_KEY, tags);
  gisPushBuildingTag(buildingId, { name: "", type: "", subcat: "", notes: "", groupId: "" });
}

// ───────── Shared-DB sync layer ─────────
// Every map store below is mirrored into the API (PostGIS) so every copy of
// the web system (localhost + GitHub Pages) sees ONE map. Writes are
// optimistic: localStorage updates immediately (instant UI + offline
// fallback), the API call rides along fire-and-forget, and a one-time sync at
// map init reconciles both directions.

// A server-issued id is numeric (map_feature rows) or 'c<n>' (custom
// buildings). Anything else is a browser temp id (gisNewId) that hasn't
// reached the DB yet.
function gisIsServerId(id) {
  return /^\d+$/.test(String(id)) || /^c\d+$/.test(String(id));
}

// Building tag keys have a THIRD form the rule above misses. The base layer
// comes from two sources: 2178 OSM ways, keyed by their numeric way id, and
// 846 footprints traced by hand into the geojson, keyed 'msb-000001'. Both are
// real rows in `building` (osm_id is TEXT for exactly this reason), so a tag on
// either belongs in the shared DB — but gisIsServerId() read 'msb-…' as a
// browser temp id and dropped the push on the floor. The tag then lived only in
// this browser's localStorage: it drew on the map, so it looked saved, while
// /api/households never saw it and the resident form's Household dropdown never
// listed it. Tagging the OSM half of the same map worked, which is what made
// the two sources look like they behaved differently.
function gisIsServerBuildingKey(id) {
  return gisIsServerId(id) || /^msb-/.test(String(id));
}

// Tells the page that something a hazard zone's coverage is computed from has
// just been written to the server: a zone added, edited or removed, or a
// building tagged or untagged as a household. The GIS page's hazard watch
// (js/pages/gis.js) re-reads GET /api/ai/map/hazards on it. Fired only once the
// write has LANDED — asking any earlier would read the old rows back.
function gisNotifyExposureChanged() {
  document.dispatchEvent(new CustomEvent("gis:exposure-changed"));
}

// The reconcile with the server (gisSyncMapState, then the incident fetch) is
// what actually FILLS the hazard, report and building-tag stores. initGisMap
// deliberately does not wait for it: the map draws from its base layers and
// repaints itself when the rest lands.
//
// Anything outside the map that counts those stores has no such repaint. The
// GIS page reads its KPI row once, immediately after the map resolves — which
// is before any of this has arrived, so on a first visit in a fresh browser
// every figure taken from a synced store is computed from an empty cache and
// nothing ever recomputes it. This event is what says "look again".
function gisNotifyMapDataReady() {
  document.dispatchEvent(new CustomEvent("gis:map-data"));
}

// Features deleted while their create-POST was still in flight: remember the
// temp id so the create can be undone when the server id arrives.
const gisPendingDeletes = new Set();

// Mirrors one tag into the shared DB (PUT /api/gis/building-tags/:key).
// Temp-id buildings are skipped — gisMigrateLocalId re-pushes the tag once
// the building's real id arrives.
//
// groupId rides along: it is what makes several footprints ONE household, so
// it has to reach the server or /api/households would list a group-tagged
// house once per building and the group would be invisible to every other
// computer. Sent empty when the building stands alone, which clears it — that
// is how a building dropped from a group's re-picked membership leaves it.
function gisPushBuildingTag(buildingId, tag, groupKeys) {
  if (typeof apiPut !== "function" || !tag) return;
  if (!gisIsServerBuildingKey(buildingId)) return;
  apiPut("/api/gis/building-tags/" + encodeURIComponent(buildingId), {
    name: tag.name || "",
    type: tag.type || "",
    subcat: tag.subcat || "",
    notes: tag.notes || "",
    groupId: tag.groupId || "",
    ...(groupKeys && groupKeys.length ? { groupKeys: groupKeys.map(String) } : {}),
  })
    // A building that becomes (or stops being) a household changes who is
    // inside any hazard zone it sits in.
    .then(gisNotifyExposureChanged)
    .catch((err) => {
    // The server refuses a household name that is already taken (it enforces
    // the same rule the tag form checks up front). Saying so beats a tag that
    // silently exists on this computer and nowhere else.
    if (/already exists/i.test(err?.message || "") && typeof showToast === "function")
      showToast(err.message, gisIcon("alertCircle"));
  });
}

// Rewrites a temp local id to the server's id everywhere it can appear —
// the feature store itself, building tags, vegetation cuts and archive
// entries — then repaints every open map.
function gisMigrateLocalId(storeKey, oldId, newId, kind) {
  if (gisPendingDeletes.has(String(oldId))) {
    gisPendingDeletes.delete(String(oldId));
    if (typeof apiDelete === "function") {
      const path =
        kind === "building"
          ? "/api/gis/custom-buildings/" + newId
          : "/api/gis/features/" + newId;
      apiDelete(path).catch(() => {});
    }
    return;
  }
  const list = gisLoadJSON(storeKey, []);
  const entry = list.find((x) => String(x.id) === String(oldId));
  if (entry) {
    entry.id = newId;
    gisSaveJSON(storeKey, list);
  }
  const tags = gisLoadJSON(GIS_BUILDING_TAGS_KEY, {});
  if (tags[oldId]) {
    tags[newId] = tags[oldId];
    delete tags[oldId];
    gisSaveJSON(GIS_BUILDING_TAGS_KEY, tags);
    gisPushBuildingTag(newId, tags[newId]);
  }
  const cuts = gisLoadJSON(GIS_VEGETATION_CUTS_KEY, {});
  if (cuts[oldId]) {
    cuts[newId] = cuts[oldId];
    delete cuts[oldId];
    gisSaveJSON(GIS_VEGETATION_CUTS_KEY, cuts);
    gisPushVegetationCuts(newId, cuts[newId]);
  }
  const archived = gisLoadJSON(GIS_ARCHIVED_BUILDINGS_KEY, []);
  const archEntry = archived.find((a) => String(a.id) === String(oldId));
  if (archEntry) {
    archEntry.id = newId;
    gisSaveJSON(GIS_ARCHIVED_BUILDINGS_KEY, archived);
  }
  Object.values(gisInstances).forEach((inst) => {
    if (inst && typeof inst.refreshAll === "function") inst.refreshAll();
  });
}

// Writes server-decided fields onto an entry already in a store — authorship,
// in practice. Needed because the store is saved before the request goes out:
// by the time the reply comes back the list this function's caller was holding
// is stale, so it re-reads rather than writing through an old reference.
//
// Silently does nothing when the entry has gone (deleted while the request was
// in flight), which is the wanted behaviour, not a swallowed error.
function gisStampFeature(storeKey, id, fields) {
  const list = gisLoadJSON(storeKey, []);
  const entry = list.find((x) => String(x.id) === String(id));
  if (!entry) return false;
  Object.assign(entry, fields);
  gisSaveJSON(storeKey, list);
  return true;
}

// "4 Dec 2026, 8:44 AM", in the reader's own locale and time zone — the same
// shape the community-report card's timestamp uses. Returns "" for a missing or
// unparseable value so a caller can test the result instead of printing
// "Invalid Date" on the map.
function gisWhen(value) {
  if (!value) return "";
  const d = new Date(value);
  return isNaN(d.getTime())
    ? ""
    : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

// Mirrors a new map feature (road / vegetation / construction / hazard /
// accident) into the DB, then swaps the temp id for the server's.
//
// This and the two helpers below hand back the request's promise — settled,
// never rejected — so a caller can act once the write has actually landed (the
// hazard functions use it to refresh the GIS page's hazard watch). Nothing to
// send resolves to undefined.
function gisPushFeature(storeKey, localId, type, coordinates, properties) {
  if (typeof apiPost !== "function") return;
  return apiPost("/api/gis/features", { type, coordinates, properties })
    .then((res) => {
      // Authorship is decided by the server from the session — the browser
      // never sends it and so has nothing to show until the reply arrives.
      // Stamped BEFORE the id swap, under the id the entry still has: the
      // swap ends by refreshing every open map, and this has to be in the
      // store by then or a zone sits anonymous until the next redraw.
      //
      // One limit worth knowing: a feature drawn with no connection is held
      // in localStorage and pushed by whichever session next syncs, so it is
      // credited to THAT account. Usually the same person at the same desk,
      // but not necessarily — the server can only record who sent it.
      gisStampFeature(storeKey, localId, {
        createdBy: res.createdBy || "",
        createdAt: res.createdAt || null,
      });
      gisMigrateLocalId(storeKey, localId, res.id, "feature");
    })
    .catch(() => {});
}

function gisPatchFeature(id, properties, coordinates) {
  if (typeof apiPatch !== "function" || !gisIsServerId(id)) return;
  const body = coordinates ? { properties, coordinates } : { properties };
  return apiPatch("/api/gis/features/" + id, body).catch(() => {});
}

function gisDeleteFeatureRemote(id) {
  if (!gisIsServerId(id)) {
    gisPendingDeletes.add(String(id));
    return;
  }
  if (typeof apiDelete === "function")
    return apiDelete("/api/gis/features/" + id).catch(() => {});
}

// Upserts a vegetation area's full cut list into osm_edit (edit_type 'cut',
// overrides {rings}). One row per vegetation id; each push replaces it.
function gisPushVegetationCuts(vegId, rings) {
  if (typeof apiPost !== "function" || !gisIsServerId(vegId)) return;
  apiPost("/api/gis/osm-edits", {
    osm_id: String(vegId),
    feature_kind: "vegetation",
    edit_type: "cut",
    overrides: { rings: rings || [] },
  }).catch(() => {});
}

// Reconciles one feature store with the server list: server rows become the
// local list (server = source of truth), local temp-id entries survive and
// get pushed up. fromServer maps a /state row to the local entry shape;
// toPush returns [coordinates, properties] for the POST.
function gisSyncFeatureList(storeKey, type, serverRows, fromServer, toPush) {
  const local = gisLoadJSON(storeKey, []);
  const server = (serverRows || []).map(fromServer);
  const unsynced = local.filter((e) => !gisIsServerId(e.id));
  gisSaveJSON(storeKey, server.concat(unsynced));
  unsynced.forEach((e) => {
    const pushed = toPush(e);
    gisPushFeature(storeKey, e.id, type, pushed[0], pushed[1]);
  });
}

// ── Household membership ─────────────────────────────────────────────────────
// A building tagged `households` IS a household, and residents point at it
// (resident.building_id). This is how many of them each one currently holds,
// keyed by the same tag key the map uses — the OSM id, or 'c<id>' for a
// custom-drawn building — so a popup can say "3 residents connected" without
// a lookup per building.
//
// A group-tagged household is one household over several footprints, and
// /api/households returns it once. Its count is written against every member
// key (`member_keys`), so clicking any of the three buildings that make up
// "Bahay ni Shane" reports the household's residents rather than only the
// ones attached to the exact footprint that was clicked.
//
// The same trip also brings back each household's CLASSIFICATIONS, which the
// server derives from the residents attached to it (see routes/households.js).
// They are what colours a household on the map: connect a senior citizen to a
// house and the house turns senior, with nothing else to fill in. Keyed the
// same way as the counts, so every footprint of a group takes the colour.
//
// A LIST, not one value — a household with a senior and a solo parent in it is
// both, and the map shows both as a gradient rather than letting one hide the
// other. Already ordered by the server, so the same set always draws the same.
//
// Best-effort and read-only: an unreachable server just means the popup omits
// the line, never that the map fails to draw.
let gisHouseholdMembers = {};
let gisHouseholdClasses = {};
// The other direction: a household's DATABASE building_id → the map key that
// draws it. Residency knows a resident's building_id and nothing else, so its
// "View on map" button has no way to name the footprint without this. Every
// member id of a group points at the group's first key, so whichever footprint
// a resident is attached to, the map flies to the same house.
let gisHouseholdKeyByBuildingId = {};

function gisHouseholdKeyForBuilding(buildingId) {
  return gisHouseholdKeyByBuildingId[String(buildingId)] || null;
}

// The classifications for a building key, in priority order — the one place the
// rest of the map asks what colour a household is.
function gisHouseholdClassesOf(buildingId) {
  return gisHouseholdClasses[String(buildingId)] || [];
}

async function gisLoadHouseholdMembers() {
  if (typeof apiGet !== "function") return;
  try {
    const rows = await apiGet("/api/households");
    const members = {};
    const classes = {};
    const keyByBuilding = {};
    rows.forEach((h) => {
      const keys =
        Array.isArray(h.member_keys) && h.member_keys.length
          ? h.member_keys
          : [h.is_custom ? "c" + h.building_id : h.osm_id];
      keys.forEach((k) => {
        if (!k) return;
        members[String(k)] = h.members || 0;
        classes[String(k)] = h.classifications || [];
      });
      (h.member_ids || [h.building_id]).forEach((id) => {
        if (id != null && keys[0]) keyByBuilding[String(id)] = String(keys[0]);
      });
    });
    gisHouseholdMembers = members;
    gisHouseholdClasses = classes;
    gisHouseholdKeyByBuildingId = keyByBuilding;
  } catch (e) {
    /* popup simply omits the member line */
  }
}

// Connecting or disconnecting a resident changes two things the map draws —
// the "3 residents connected" line and the household's classification colour —
// and both come from /api/households. The residents modal calls this after a
// change so the map agrees with what the modal just did, without a reload.
async function gisRefreshHouseholds() {
  await gisLoadHouseholdMembers();
  Object.values(gisInstances).forEach((inst) => inst.refreshBuildings?.());
}

// One-time full reconciliation with the shared DB (GET /api/gis/state):
// pulls every feature type, pushes anything that only exists in this
// browser's localStorage, and leaves localStorage holding the server state
// (so the app still renders something when the server is unreachable).
let gisStateSynced = false;
async function gisSyncMapState() {
  if (gisStateSynced || typeof apiGet !== "function") return;
  gisStateSynced = true;
  try {
    const state = await apiGet("/api/gis/state");

    // 1 — building tags (merge; local wins on conflict)
    const serverTags = (state && state.buildingTags) || {};
    const localTags = gisLoadBuildingTags();
    let tagsChanged = false;
    Object.keys(serverTags).forEach((id) => {
      if (!localTags[id]) {
        localTags[id] = gisNormalizeBuildingTag(serverTags[id]);
        tagsChanged = true;
        return;
      }
      // Group membership is a shared fact, not this browser's opinion: a tag
      // this browser already knows still takes the server's groupId, which is
      // how a group tagged on one computer becomes a group on every other.
      // Only when the server has NO group does the local one win, so a group
      // made while the API was unreachable survives (and is pushed below)
      // instead of being wiped by the first successful sync.
      const serverGroup = serverTags[id].groupId || "";
      if (serverGroup && localTags[id].groupId !== serverGroup) {
        localTags[id] = { ...localTags[id], groupId: serverGroup };
        tagsChanged = true;
      }
    });
    Object.keys(localTags).forEach((id) => {
      const local = localTags[id];
      const server = serverTags[id];
      if (!server || (local.groupId && !server.groupId)) gisPushBuildingTag(id, local);
    });
    if (tagsChanged) gisSaveJSON(GIS_BUILDING_TAGS_KEY, localTags);

    // 2 — custom buildings ('c<id>' locally, matching their tag key)
    const localB = gisLoadJSON(GIS_CUSTOM_BUILDINGS_KEY, []);
    const serverB = (state.customBuildings || []).map((b) => ({
      id: "c" + b.id,
      coordinates: b.coordinates,
    }));
    const unsyncedB = localB.filter((b) => !gisIsServerId(b.id));
    gisSaveJSON(GIS_CUSTOM_BUILDINGS_KEY, serverB.concat(unsyncedB));
    unsyncedB.forEach((b) => {
      apiPost("/api/gis/custom-buildings", { coordinates: b.coordinates })
        .then((res) =>
          gisMigrateLocalId(GIS_CUSTOM_BUILDINGS_KEY, b.id, "c" + res.id, "building"),
        )
        .catch(() => {});
    });

    // 3 — staff-drawn features by type
    const f = state.features || {};
    gisSyncFeatureList(
      GIS_CUSTOM_ROADS_KEY, "road", f.road,
      (x) => ({ id: x.id, coordinates: x.coordinates, name: x.name || "", roadType: x.roadType || "local" }),
      (e) => [e.coordinates, { custom: true, name: e.name || "", roadType: e.roadType || "local" }],
    );
    gisSyncFeatureList(
      GIS_CUSTOM_VEGETATION_KEY, "vegetation", f.vegetation,
      (x) => ({ id: x.id, coordinates: x.coordinates[0], kind: x.kind || "", notes: x.notes || "" }),
      (e) => [[e.coordinates], { custom: true, kind: e.kind || "", notes: e.notes || "" }],
    );
    gisSyncFeatureList(
      GIS_CUSTOM_CONSTRUCTION_KEY, "construction", f.construction,
      (x) => ({ id: x.id, coordinates: x.coordinates[0], name: x.name || "", status: x.status || "planned", notes: x.notes || "" }),
      (e) => [[e.coordinates], { name: e.name || "", status: e.status || "planned", notes: e.notes || "" }],
    );
    gisSyncFeatureList(
      GIS_HAZARD_ZONES_KEY, "hazard", f.hazard,
      // createdBy/updatedBy arrive only for staff (routes/gis.js GET /state
      // leaves them out for the public map), and this replaces the whole
      // store on every sync — so signing out takes the names back out of the
      // browser rather than leaving them cached in it.
      (x) => ({ id: x.id, point: x.coordinates, radius: x.radius || GIS_HAZARD_PING_RADIUS, hazardType: x.hazardType || "other", severity: x.severity || "", notes: x.notes || "", createdBy: x.createdBy || "", createdAt: x.createdAt || null, updatedBy: x.updatedBy || "", updatedAt: x.updatedAt || null }),
      (e) => [e.point, { hazardType: e.hazardType || "other", severity: e.severity || "", notes: e.notes || "", radius: e.radius || GIS_HAZARD_PING_RADIUS }],
    );
    gisSyncFeatureList(
      GIS_ACCIDENTS_KEY, "accident", f.accident,
      (x) => ({ id: x.id, point: x.coordinates, incidentType: x.incidentType || "other", notes: x.notes || "" }),
      (e) => [e.point, { incidentType: e.incidentType || "other", notes: e.notes || "" }],
    );

    // 4 — tombstoned OSM buildings (osm_edit 'delete')
    const edits = state.osmEdits || [];
    const serverDeleted = edits
      .filter((e) => e.edit_type === "delete" && e.feature_kind === "building")
      .map((e) => String(e.osm_id));
    const localDeleted = gisLoadDeletedBuildings().map(String);
    localDeleted
      .filter((id) => !serverDeleted.includes(id))
      .forEach((id) => {
        apiPost("/api/gis/osm-edits", {
          osm_id: id,
          feature_kind: "building",
          edit_type: "delete",
        }).catch(() => {});
      });
    gisSaveJSON(
      GIS_DELETED_BUILDINGS_KEY,
      Array.from(new Set(serverDeleted.concat(localDeleted))),
    );

    // 5 — vegetation cuts (osm_edit 'cut', overrides {rings})
    const serverCuts = {};
    edits
      .filter((e) => e.edit_type === "cut" && e.feature_kind === "vegetation")
      .forEach((e) => {
        serverCuts[e.osm_id] = (e.overrides && e.overrides.rings) || [];
      });
    const localCuts = gisLoadJSON(GIS_VEGETATION_CUTS_KEY, {});
    Object.keys(localCuts).forEach((vegId) => {
      if (!serverCuts[vegId]) gisPushVegetationCuts(vegId, localCuts[vegId]);
    });
    gisSaveJSON(GIS_VEGETATION_CUTS_KEY, Object.assign({}, serverCuts, localCuts));

    // 5b — moved/rotated base-layer buildings (osm_edit 'geom', overrides {ring})
    const serverGeoms = {};
    edits
      .filter((e) => e.edit_type === "geom" && e.feature_kind === "building")
      .forEach((e) => {
        const ring = e.overrides && e.overrides.ring;
        if (Array.isArray(ring) && ring.length >= 3) serverGeoms[e.osm_id] = ring;
      });
    const localGeoms = gisLoadBuildingGeoms();
    Object.keys(localGeoms).forEach((id) => {
      if (!serverGeoms[id]) gisPushBuildingGeom(id, localGeoms[id]);
    });
    gisSaveJSON(GIS_BUILDING_GEOMS_KEY, Object.assign({}, serverGeoms, localGeoms));

    // 6 — archived buildings (shared archive table)
    try {
      await gisMergeServerArchive(await apiGet("/api/gis/archive"));
    } catch (e) {
      /* archive list stays local */
    }

    // 7 — community reports now come from /api/incidents
    await gisSyncCommunityReports();
  } catch (e) {
    gisStateSynced = false; // retry on the next map init
  }
}

// ── Custom-drawn features: merged with OSM-sourced features at render time ──
function gisCustomBuildingFeatures() {
  return gisLoadJSON(GIS_CUSTOM_BUILDINGS_KEY, []).map((b) => ({
    type: "Feature",
    properties: { id: b.id, custom: true },
    geometry: { type: "Polygon", coordinates: [b.coordinates] },
  }));
}
function gisAddCustomBuilding(ring) {
  const list = gisLoadJSON(GIS_CUSTOM_BUILDINGS_KEY, []);
  const id = gisNewId("bld");
  list.push({ id, coordinates: ring });
  gisSaveJSON(GIS_CUSTOM_BUILDINGS_KEY, list);
  // Mirror into the DB; the temp id becomes 'c<building_id>' when it lands.
  if (typeof apiPost === "function")
    apiPost("/api/gis/custom-buildings", { coordinates: ring })
      .then((res) => gisMigrateLocalId(GIS_CUSTOM_BUILDINGS_KEY, id, "c" + res.id, "building"))
      .catch(() => {});
  if (typeof logAudit === "function")
    logAudit("MAP_BUILDING_ADD", `New building outline drawn on map (${id})`, "info", "map");
  return id;
}
function gisDeleteCustomBuilding(id) {
  const list = gisLoadJSON(GIS_CUSTOM_BUILDINGS_KEY, []).filter((b) => b.id !== id);
  gisSaveJSON(GIS_CUSTOM_BUILDINGS_KEY, list);
  gisClearBuildingTag(id);
  if (!gisIsServerId(id)) {
    gisPendingDeletes.add(String(id));
  } else if (typeof apiDelete === "function") {
    apiDelete("/api/gis/custom-buildings/" + encodeURIComponent(id)).catch(() => {});
  }
}

// Pre-existing (OSM-sourced) buildings live in a static geojson file, so they
// can't be removed from the source data — instead we keep a tombstone list of
// their ids and filter them out at render time, same net effect as deleting.
function gisLoadDeletedBuildings() {
  return gisLoadJSON(GIS_DELETED_BUILDINGS_KEY, []);
}

// Same arrangement for a base-layer building that has been MOVED: the source
// geometry is left alone and the corrected outline is drawn in its place.
function gisLoadBuildingGeoms() {
  return gisLoadJSON(GIS_BUILDING_GEOMS_KEY, {});
}
function gisPushBuildingGeom(id, ring) {
  if (typeof apiPost !== "function") return;
  apiPost("/api/gis/osm-edits", {
    osm_id: String(id),
    feature_kind: "building",
    edit_type: "geom",
    overrides: { ring },
  }).catch(() => {});
}
// Puts a building back where the base layer says it is.
function gisResetBuildingGeom(id) {
  const geoms = gisLoadBuildingGeoms();
  if (!(id in geoms)) return false;
  delete geoms[id];
  gisSaveJSON(GIS_BUILDING_GEOMS_KEY, geoms);
  if (typeof apiDelete === "function")
    apiDelete(
      `/api/gis/osm-edits?osm_id=${encodeURIComponent(id)}&feature_kind=building&edit_type=geom`,
    ).catch(() => {});
  return true;
}

// Records a building's new outline. A drawn building simply IS its geometry, so
// that is rewritten in place; a base-layer one keeps its original and gets a
// delta drawn over it.
function gisSetBuildingGeom(id, ring, isCustom) {
  if (isCustom) {
    const list = gisLoadJSON(GIS_CUSTOM_BUILDINGS_KEY, []);
    const entry = list.find((b) => String(b.id) === String(id));
    if (entry) {
      entry.coordinates = ring;
      gisSaveJSON(GIS_CUSTOM_BUILDINGS_KEY, list);
    }
    if (typeof apiPatch === "function" && gisIsServerId(id))
      apiPatch("/api/gis/custom-buildings/" + encodeURIComponent(id), {
        coordinates: ring,
      }).catch(() => {});
    return;
  }
  const geoms = gisLoadBuildingGeoms();
  geoms[String(id)] = ring;
  gisSaveJSON(GIS_BUILDING_GEOMS_KEY, geoms);
  gisPushBuildingGeom(id, ring);
}
function gisSoftDeleteBuilding(id) {
  // Stored as a string, the one form the list holds everywhere else (the
  // server's tombstones arrive as strings) — so the id a numeric OSM way is
  // tombstoned under matches the id it is filtered by.
  const list = gisLoadDeletedBuildings().map(String);
  if (!list.includes(String(id))) list.push(String(id));
  gisSaveJSON(GIS_DELETED_BUILDINGS_KEY, list);
  gisClearBuildingTag(id);
  // Tombstone in the shared DB so every client hides this OSM building.
  if (typeof apiPost === "function")
    apiPost("/api/gis/osm-edits", {
      osm_id: String(id),
      feature_kind: "building",
      edit_type: "delete",
    }).catch(() => {});
}

// Deleted buildings land here instead of just vanishing, so they can be
// restored from the Archive module (see js/pages/archive.js) rather than a
// transient in-map "Undo" that disappears after a few seconds.
function gisLoadArchivedBuildings() {
  return gisLoadJSON(GIS_ARCHIVED_BUILDINGS_KEY, []);
}
// Reconciles this browser's copy of the recycle bin with the server's.
//
// The server is authoritative for everything it has ever been told about. The
// one thing it cannot know is a deletion this browser made while offline, so
// that — and only that — is uploaded from here.
//
// The distinction is the whole point. This used to upload every local entry
// the server's list did not contain, on the assumption that "missing from the
// server" meant "never sent". It does not: an entry is also missing once the
// retention timer purged it, once someone restored it (restored snapshots are
// filtered out of the list), and once someone permanently deleted it. All
// three were re-uploaded as fresh deletions with a fresh 30-day timer. After a
// month of downtime the boot sweep purged eight expired buildings at 08:40 and
// this loop put all eight back at 08:47, and it would have done so again on
// every map load, forever.
//
// `pendingUpload` is what tells the two cases apart — set when a delete is
// recorded, cleared the moment the server acknowledges it. Entries stored
// before this flag existed have no `pendingUpload` and are therefore treated
// as already-known-to-the-server, which is what stops the loop for the
// snapshots currently stuck in it.
async function gisMergeServerArchive(serverRows) {
  const server = Array.isArray(serverRows) ? serverRows : [];
  const serverIds = new Set(server.map((a) => String(a.id)));
  const pending = gisLoadArchivedBuildings().filter(
    (a) => a.pendingUpload && !serverIds.has(String(a.id)),
  );
  // Keep the pending ones visible while they upload, so an offline deletion
  // does not vanish from the list between the sync and the acknowledgement.
  gisSaveJSON(GIS_ARCHIVED_BUILDINGS_KEY, server.concat(pending));
  // One at a time: each acknowledgement rewrites the whole localStorage list,
  // and two landing in the same tick would have the second overwrite the
  // first's cleared flag. There are never more than a handful.
  for (const a of pending) await gisUploadArchivedBuilding(a);
  return server.length;
}

// Sends one archived building to the server and clears its pending flag on
// acknowledgement. The server answers with the row it actually holds — its own
// archiveId and purgeAfter — so the countdown shown here is the one the
// sweeper will act on rather than a guess made in the browser.
function gisUploadArchivedBuilding(entry) {
  if (typeof apiPost !== "function") return Promise.resolve(false);
  return apiPost("/api/gis/archive", {
    id: entry.id,
    isCustom: entry.isCustom,
    coordinates: entry.coordinates,
    tag: entry.tag,
    archivedAt: entry.archivedAt,
    account_id: (typeof getSession === "function" && (getSession() || {}).account_id) || null,
  })
    .then((res) => {
      const list = gisLoadArchivedBuildings().map((b) =>
        String(b.id) === String(entry.id)
          ? {
              ...b,
              pendingUpload: false,
              archiveId: (res && res.archiveId) || b.archiveId,
              purgeAfter: (res && res.purgeAfter) || b.purgeAfter,
            }
          : b,
      );
      gisSaveJSON(GIS_ARCHIVED_BUILDINGS_KEY, list);
      return true;
    })
    .catch(() => false); // stays pending; the next sync retries it
}

function gisArchiveBuilding(entry) {
  const list = gisLoadArchivedBuildings();
  const local = { ...entry, archivedAt: Date.now(), pendingUpload: true };
  list.push(local);
  gisSaveJSON(GIS_ARCHIVED_BUILDINGS_KEY, list);
  // Snapshot into the shared archive table so the Archive page shows the
  // same recycle bin on every device.
  gisUploadArchivedBuilding(local);
  if (typeof logAudit === "function")
    logAudit(
      "MAP_BUILDING_DELETE",
      `Building "${entry.tag?.name || "Untagged"}" (${entry.id}) deleted from map — moved to Archive`,
      "warning",
      "map",
    );
}
function gisRemoveArchivedBuilding(id) {
  gisSaveJSON(GIS_ARCHIVED_BUILDINGS_KEY, gisLoadArchivedBuildings().filter((b) => String(b.id) !== String(id)));
}
// Reverses a building's deletion using the snapshot captured at delete time —
// re-adds the custom building (or un-tombstones the OSM one) and restores its
// tag. Returns false if the archive entry is already gone.
function gisRestoreArchivedBuilding(id) {
  const entry = gisLoadArchivedBuildings().find((b) => String(b.id) === String(id));
  if (!entry) return false;
  if (entry.isCustom && entry.coordinates) {
    const list = gisLoadJSON(GIS_CUSTOM_BUILDINGS_KEY, []);
    list.push({ id: entry.id, coordinates: entry.coordinates });
    gisSaveJSON(GIS_CUSTOM_BUILDINGS_KEY, list);
    // A custom building that never reached the DB (temp id) is re-created
    // there now; synced ones are re-activated by the archive/restore call.
    if (!gisIsServerId(entry.id) && typeof apiPost === "function")
      apiPost("/api/gis/custom-buildings", { coordinates: entry.coordinates })
        .then((res) => gisMigrateLocalId(GIS_CUSTOM_BUILDINGS_KEY, entry.id, "c" + res.id, "building"))
        .catch(() => {});
  } else if (!entry.isCustom) {
    gisSaveJSON(GIS_DELETED_BUILDINGS_KEY, gisLoadDeletedBuildings().filter((did) => String(did) !== String(entry.id)));
  }
  // Server side: mark the snapshot restored, re-activate the building /
  // remove the tombstone, and put the tag back on the row.
  if (typeof apiPost === "function")
    apiPost("/api/gis/archive/restore", { id: String(entry.id) }).catch(() => {});
  // The tag comes back with it — unless it names a household and that name was
  // given to another house while this one sat in the Archive. The building then
  // returns untagged (the server does the same), because restoring the name
  // would be the one duplicate the rest of the map cannot produce.
  if (entry.tag) {
    const restored = gisNormalizeBuildingTag(entry.tag);
    const clash =
      restored.type === "households"
        ? gisFindHouseholdNameConflict(restored.name, [entry.id], restored.groupId)
        : null;
    if (clash) {
      if (typeof showToast === "function")
        showToast(
          `Building restored without its tag — "${clash.tag.name}" is now another household`,
          gisIcon("alertCircle"),
        );
    } else {
      gisSaveBuildingTag(entry.id, restored);
    }
  }
  gisRemoveArchivedBuilding(entry.id);
  if (typeof logAudit === "function")
    logAudit(
      "ARCHIVE_BUILDING_RESTORE",
      `Building "${entry.tag?.name || "Untagged"}" (${entry.id}) restored to map from Archive`,
      "info",
      "archive",
    );
  return true;
}

function gisCustomRoadFeatures() {
  return gisLoadJSON(GIS_CUSTOM_ROADS_KEY, []).map((r) => ({
    type: "Feature",
    properties: { id: r.id, custom: true, name: r.name, roadType: r.roadType },
    geometry: { type: "LineString", coordinates: r.coordinates },
  }));
}
function gisAddCustomRoad(line, name, roadType) {
  const list = gisLoadJSON(GIS_CUSTOM_ROADS_KEY, []);
  const id = gisNewId("road");
  list.push({ id, coordinates: line, name, roadType });
  gisSaveJSON(GIS_CUSTOM_ROADS_KEY, list);
  gisPushFeature(GIS_CUSTOM_ROADS_KEY, id, "road", line, {
    custom: true,
    name: name || "",
    roadType: roadType || "local",
  });
  if (typeof logAudit === "function")
    logAudit("MAP_ROAD_ADD", `Road "${name || "Unnamed"}" (${roadType}) drawn on map`, "info", "map");
  return id;
}
function gisUpdateCustomRoad(id, name, roadType) {
  const list = gisLoadJSON(GIS_CUSTOM_ROADS_KEY, []);
  const road = list.find((r) => r.id === id);
  if (road) {
    road.name = name;
    road.roadType = roadType;
    gisSaveJSON(GIS_CUSTOM_ROADS_KEY, list);
    gisPatchFeature(id, { custom: true, name: name || "", roadType: roadType || "local" });
    if (typeof logAudit === "function")
      logAudit("MAP_ROAD_EDIT", `Road "${name || "Unnamed"}" (${roadType}) updated`, "info", "map");
  }
}
function gisDeleteCustomRoad(id) {
  const list = gisLoadJSON(GIS_CUSTOM_ROADS_KEY, []);
  const road = list.find((r) => r.id === id);
  gisSaveJSON(GIS_CUSTOM_ROADS_KEY, list.filter((r) => r.id !== id));
  gisDeleteFeatureRemote(id);
  if (typeof logAudit === "function")
    logAudit("MAP_ROAD_DELETE", `Road "${road?.name || id}" deleted from map`, "warning", "map");
}

function gisCustomVegetationFeatures() {
  return gisLoadJSON(GIS_CUSTOM_VEGETATION_KEY, []).map((v) => ({
    type: "Feature",
    properties: { id: v.id, custom: true, kind: v.kind, notes: v.notes },
    geometry: { type: "Polygon", coordinates: [v.coordinates] },
  }));
}
function gisAddCustomVegetation(ring, kind, notes) {
  const list = gisLoadJSON(GIS_CUSTOM_VEGETATION_KEY, []);
  const id = gisNewId("veg");
  list.push({ id, coordinates: ring, kind, notes });
  gisSaveJSON(GIS_CUSTOM_VEGETATION_KEY, list);
  gisPushFeature(GIS_CUSTOM_VEGETATION_KEY, id, "vegetation", [ring], {
    custom: true,
    kind: kind || "",
    notes: notes || "",
  });
  if (typeof logAudit === "function")
    logAudit("MAP_VEGETATION_ADD", `Vegetation area (${kind || "unspecified"}) drawn on map (${id})`, "info", "map");
  return id;
}
function gisUpdateCustomVegetation(id, kind, notes) {
  const list = gisLoadJSON(GIS_CUSTOM_VEGETATION_KEY, []);
  const v = list.find((x) => x.id === id);
  if (v) {
    v.kind = kind;
    v.notes = notes;
    gisSaveJSON(GIS_CUSTOM_VEGETATION_KEY, list);
    gisPatchFeature(id, { custom: true, kind: kind || "", notes: notes || "" });
    if (typeof logAudit === "function")
      logAudit("MAP_VEGETATION_EDIT", `Vegetation area ${id} updated (${kind || "unspecified"})`, "info", "map");
  }
}
function gisDeleteCustomVegetation(id) {
  gisSaveJSON(GIS_CUSTOM_VEGETATION_KEY, gisLoadJSON(GIS_CUSTOM_VEGETATION_KEY, []).filter((v) => v.id !== id));
  gisClearVegetationCuts(id);
  gisDeleteFeatureRemote(id);
  if (typeof logAudit === "function")
    logAudit("MAP_VEGETATION_DELETE", `Vegetation area ${id} deleted from map`, "warning", "map");
}

// Vegetation "cut" tool — trims a bite out of a vegetation area (custom-drawn
// or pre-existing/OSM alike) by storing the traced shape keyed by vegetation
// id. Rendered as an SVG <mask> on the vegetation path (see
// gisCreateMap/buildVegetationCutMask) rather than merged into the polygon's
// own rings — a mask can only ever hide pixels the path already paints, so a
// cut traced outside the vegetation's own outline has no effect instead of
// showing up as a brand new filled shape.
function gisLoadVegetationCuts() {
  return gisLoadJSON(GIS_VEGETATION_CUTS_KEY, {});
}
function gisAddVegetationCut(vegId, cutRing) {
  const cuts = gisLoadVegetationCuts();
  if (!cuts[vegId]) cuts[vegId] = [];
  cuts[vegId].push(cutRing);
  gisSaveJSON(GIS_VEGETATION_CUTS_KEY, cuts);
  gisPushVegetationCuts(vegId, cuts[vegId]);
  if (typeof logAudit === "function")
    logAudit("MAP_VEGETATION_TRIM", `Vegetation area ${vegId} trimmed (cut applied)`, "info", "map");
}
function gisClearVegetationCuts(vegId) {
  const cuts = gisLoadVegetationCuts();
  if (cuts[vegId]) {
    delete cuts[vegId];
    gisSaveJSON(GIS_VEGETATION_CUTS_KEY, cuts);
    if (typeof apiDelete === "function" && gisIsServerId(vegId))
      apiDelete(
        `/api/gis/osm-edits?osm_id=${encodeURIComponent(vegId)}&feature_kind=vegetation&edit_type=cut`,
      ).catch(() => {});
  }
}

function gisAllConstructionFeatures() {
  return gisLoadJSON(GIS_CUSTOM_CONSTRUCTION_KEY, []).map((c) => ({
    type: "Feature",
    properties: { id: c.id, name: c.name, status: c.status, notes: c.notes },
    geometry: { type: "Polygon", coordinates: [c.coordinates] },
  }));
}
function gisAddConstruction(ring, name, status, notes) {
  const list = gisLoadJSON(GIS_CUSTOM_CONSTRUCTION_KEY, []);
  const id = gisNewId("con");
  list.push({ id, coordinates: ring, name, status, notes });
  gisSaveJSON(GIS_CUSTOM_CONSTRUCTION_KEY, list);
  gisPushFeature(GIS_CUSTOM_CONSTRUCTION_KEY, id, "construction", [ring], {
    name: name || "",
    status: status || "planned",
    notes: notes || "",
  });
  if (typeof logAudit === "function")
    logAudit("MAP_CONSTRUCTION_ADD", `Construction area "${name || "Unnamed"}" (${status}) added to map`, "info", "map");
  return id;
}
function gisUpdateConstruction(id, name, status, notes) {
  const list = gisLoadJSON(GIS_CUSTOM_CONSTRUCTION_KEY, []);
  const c = list.find((x) => x.id === id);
  if (c) {
    Object.assign(c, { name, status, notes });
    gisSaveJSON(GIS_CUSTOM_CONSTRUCTION_KEY, list);
    gisPatchFeature(id, { name: name || "", status: status || "planned", notes: notes || "" });
    if (typeof logAudit === "function")
      logAudit("MAP_CONSTRUCTION_EDIT", `Construction area "${name || "Unnamed"}" updated (${status})`, "info", "map");
  }
}
function gisDeleteConstruction(id) {
  const list = gisLoadJSON(GIS_CUSTOM_CONSTRUCTION_KEY, []);
  const c = list.find((x) => x.id === id);
  gisSaveJSON(GIS_CUSTOM_CONSTRUCTION_KEY, list.filter((x) => x.id !== id));
  gisDeleteFeatureRemote(id);
  if (typeof logAudit === "function")
    logAudit("MAP_CONSTRUCTION_DELETE", `Construction area "${c?.name || id}" deleted from map`, "warning", "map");
}

// Hazard zones are ping-only (a general-area marker with an adjustable
// radius) — there is no polygon-boundary hazard drawing tool.
function gisAllHazardFeatures() {
  return gisLoadJSON(GIS_HAZARD_ZONES_KEY, []).map((h) => ({
    type: "Feature",
    properties: {
      id: h.id,
      hazardType: h.hazardType,
      severity: h.severity,
      notes: h.notes,
      radius: h.radius || GIS_HAZARD_PING_RADIUS,
      // Who marked the zone and who last changed it, for the popup. Empty on
      // a visitor's map, which is never sent them.
      createdBy: h.createdBy || "",
      createdAt: h.createdAt || null,
      updatedBy: h.updatedBy || "",
      updatedAt: h.updatedAt || null,
    },
    geometry: { type: "Point", coordinates: h.point },
  }));
}
function gisAddHazardPing(point, radius, hazardType, severity, notes) {
  const list = gisLoadJSON(GIS_HAZARD_ZONES_KEY, []);
  const id = gisNewId("haz");
  list.push({ id, point, radius, hazardType, severity, notes });
  gisSaveJSON(GIS_HAZARD_ZONES_KEY, list);
  Promise.resolve(
    gisPushFeature(GIS_HAZARD_ZONES_KEY, id, "hazard", point, {
      hazardType: hazardType || "other",
      severity: severity || "",
      notes: notes || "",
      radius: radius || GIS_HAZARD_PING_RADIUS,
    }),
  ).then(gisNotifyExposureChanged);
  if (typeof logAudit === "function")
    logAudit(
      "MAP_HAZARD_ADD",
      `Hazard zone marked on map — ${hazardType || "unspecified"} (${severity || "unrated"} severity)`,
      severity === "critical" ? "critical" : "warning",
      "map",
    );
  return id;
}
function gisUpdateHazard(id, hazardType, severity, notes) {
  const list = gisLoadJSON(GIS_HAZARD_ZONES_KEY, []);
  const h = list.find((x) => x.id === id);
  if (h) {
    Object.assign(h, { hazardType, severity, notes });
    gisSaveJSON(GIS_HAZARD_ZONES_KEY, list);
    Promise.resolve(
      gisPatchFeature(id, {
        hazardType: hazardType || "other",
        severity: severity || "",
        notes: notes || "",
        radius: h.radius || GIS_HAZARD_PING_RADIUS,
      }),
    ).then((res) => {
      // Who the edit is now credited to, from the server rather than from
      // this browser's idea of who it is signed in as — the stored row is the
      // record, and the popup should show the record.
      //
      // `changed: false` is a Save that altered nothing (opened, read, saved):
      // the server deliberately stamps nobody for that, so neither does this.
      // Re-rendering here because the form's own renderHazards() has already
      // run by the time this reply lands.
      if (res && res.changed &&
          gisStampFeature(GIS_HAZARD_ZONES_KEY, id, {
            updatedBy: res.updatedBy || "",
            updatedAt: res.updatedAt || null,
          }))
        Object.values(gisInstances).forEach((inst) => {
          if (inst && typeof inst.refreshAll === "function") inst.refreshAll();
        });
      gisNotifyExposureChanged();
    });
    if (typeof logAudit === "function")
      logAudit(
        "MAP_HAZARD_EDIT",
        `Hazard zone ${id} updated — ${hazardType || "unspecified"} (${severity || "unrated"} severity)`,
        severity === "critical" ? "critical" : "info",
        "map",
      );
  }
}
function gisDeleteHazard(id) {
  const list = gisLoadJSON(GIS_HAZARD_ZONES_KEY, []);
  const h = list.find((x) => x.id === id);
  gisSaveJSON(GIS_HAZARD_ZONES_KEY, list.filter((x) => x.id !== id));
  Promise.resolve(gisDeleteFeatureRemote(id)).then(gisNotifyExposureChanged);
  if (typeof logAudit === "function")
    logAudit("MAP_HAZARD_DELETE", `Hazard zone (${h?.hazardType || id}) removed from map`, "warning", "map");
}

// Accidents/incidents — point markers rendered as an icon per incident type.
function gisAllAccidentFeatures() {
  return gisLoadJSON(GIS_ACCIDENTS_KEY, []).map((a) => ({
    type: "Feature",
    properties: { id: a.id, incidentType: a.incidentType, notes: a.notes },
    geometry: { type: "Point", coordinates: a.point },
  }));
}
function gisAddAccident(point, incidentType, notes) {
  const list = gisLoadJSON(GIS_ACCIDENTS_KEY, []);
  const id = gisNewId("acc");
  list.push({ id, point, incidentType, notes });
  gisSaveJSON(GIS_ACCIDENTS_KEY, list);
  gisPushFeature(GIS_ACCIDENTS_KEY, id, "accident", point, {
    incidentType: incidentType || "other",
    notes: notes || "",
  });
  if (typeof logAudit === "function")
    logAudit("MAP_INCIDENT_ADD", `Accident/incident marker (${incidentType || "unspecified"}) placed on map`, "warning", "map");
  return id;
}
function gisUpdateAccident(id, incidentType, notes) {
  const list = gisLoadJSON(GIS_ACCIDENTS_KEY, []);
  const a = list.find((x) => x.id === id);
  if (a) {
    Object.assign(a, { incidentType, notes });
    gisSaveJSON(GIS_ACCIDENTS_KEY, list);
    gisPatchFeature(id, { incidentType: incidentType || "other", notes: notes || "" });
    if (typeof logAudit === "function")
      logAudit("MAP_INCIDENT_EDIT", `Accident/incident marker ${id} updated (${incidentType || "unspecified"})`, "info", "map");
  }
}
function gisDeleteAccident(id) {
  const list = gisLoadJSON(GIS_ACCIDENTS_KEY, []);
  const a = list.find((x) => x.id === id);
  gisSaveJSON(GIS_ACCIDENTS_KEY, list.filter((x) => x.id !== id));
  gisDeleteFeatureRemote(id);
  if (typeof logAudit === "function")
    logAudit("MAP_INCIDENT_DELETE", `Accident/incident marker (${a?.incidentType || id}) removed from map`, "warning", "map");
}

// Community reports — resident-submitted concern pins with reporter details.
//
// Single source of truth: the incident table (/api/incidents) — the same
// records the Blotter page uses. An in-memory cache holds
// the rows in the legacy record shape every renderer already reads, and the
// old localStorage key is kept only as a last-known snapshot for offline.
let gisReportsCache = null;
let gisReportsFetchedAt = 0;

function gisReportFromIncident(row) {
  const name = row.complainant_name || "Resident";
  const role = row.reporter_role || "";
  const official = ["Admin", "Officer", "Staff"].includes(role);
  return {
    id: row.id,
    caseNo: row.case_no,
    point: [Number(row.lng), Number(row.lat)],
    // Filed without a pin. Its point is the barangay centroid the server
    // stores as a placeholder, not where anything happened, so it stays in the
    // feed and the blotter but is never drawn on the map (gisAllReportFeatures).
    noPin: row.pinned === false,
    reportType: row.report_type,
    title: row.title || GIS_REPORT_TYPE_META[row.report_type]?.label || "Incident",
    comment: row.narration || "",
    reporterRole: role,
    reporter: {
      name,
      initials: name.charAt(0).toUpperCase(),
      role: official ? "Barangay Official" : "Resident",
      purok: null,
    },
    complainant: name,
    contact: row.contact || "",
    respondent: row.respondent || "",
    witnesses: row.witnesses || "",
    // How it reached the barangay: a logged call, the portal, the counter.
    // NULL on rows filed before the column existed, which the pages show as
    // nothing rather than guessing (SMS-HOTLINE-PLAN.md 4.2).
    source: row.source || null,
    createdAt: Date.parse(row.created_at) || Date.now(),
    resolved: row.status === "resolved" || row.status === "dismissed",
    resolvedAt: row.resolved_at ? Date.parse(row.resolved_at) : null,
  };
}

function gisSaveReportsCache() {
  if (gisReportsCache) gisSaveJSON(GIS_COMMUNITY_REPORTS_KEY, gisReportsCache);
}

// Refreshes the cache from /api/incidents (throttled). Legacy local-only
// reports (temp 'rpt_*' ids from before reports lived in the DB) are pushed
// up once, then the server list wins. Re-renders the feed/blotter only when
// the data actually changed, so render → sync → render can't loop.
async function gisSyncCommunityReports() {
  if (typeof apiGet !== "function") return;
  if (Date.now() - gisReportsFetchedAt < 5000) return;
  gisReportsFetchedAt = Date.now();
  try {
    let rows = await apiGet("/api/incidents");

    // One-time migration: push reports that only exist in this browser.
    const known = new Set(rows.map((r) => r.case_no));
    const legacy = gisLoadJSON(GIS_COMMUNITY_REPORTS_KEY, []).filter(
      (r) => !gisIsServerId(r.id) && !known.has(r.caseNo),
    );
    if (legacy.length) {
      await Promise.all(
        legacy.map((r) =>
          apiPost("/api/incidents", {
            report_type: r.reportType || "other",
            title: r.title || "Incident",
            narration: r.comment || r.title || "—",
            complainant_name: r.complainant || r.reporter?.name || "Resident",
            contact: r.contact || null,
            respondent: r.respondent || null,
            witnesses: r.witnesses || null,
            lng: r.point?.[0],
            lat: r.point?.[1],
          }).catch(() => null),
        ),
      );
      rows = await apiGet("/api/incidents");
    }

    const fresh = rows.map(gisReportFromIncident);
    const changed = JSON.stringify(fresh) !== JSON.stringify(gisReportsCache);
    gisReportsCache = fresh;
    gisSaveReportsCache();
    if (changed) {
      if (typeof renderReportFeed === "function") renderReportFeed();
      if (window.CURRENT_PAGE === "incidents" && typeof renderPage === "function") renderPage();
      Object.values(gisInstances).forEach((inst) => {
        if (inst && typeof inst.refreshAll === "function") inst.refreshAll();
      });
      gisNotifyMapDataReady();
    }
  } catch (e) {
    /* offline — keep the last snapshot */
  }
}

function gisAllCommunityReports() {
  if (gisReportsCache) return gisReportsCache;
  return gisLoadJSON(GIS_COMMUNITY_REPORTS_KEY, []);
}
function gisAllReportFeatures() {
  return gisAllCommunityReports()
    .filter((r) => !r.noPin)
    .map((r) => ({
    type: "Feature",
    properties: {
      id: r.id,
      caseNo: r.caseNo || null,
      reportType: r.reportType,
      title: r.title,
      comment: r.comment,
      reporter: r.reporter,
      reporterRole: r.reporterRole || "",
      createdAt: r.createdAt,
      resolved: !!r.resolved,
      resolvedAt: r.resolvedAt || null,
    },
    geometry: { type: "Point", coordinates: r.point },
  }));
}
// Sequential blotter case number, e.g. "INC-2026-001". Numbering restarts each
// calendar year; the sequence is the count of reports already filed this year.
function gisNextCaseNo(existing) {
  const year = new Date().getFullYear();
  const soFar = existing.filter((r) => new Date(r.createdAt || 0).getFullYear() === year).length;
  return `INC-${year}-${String(soFar + 1).padStart(3, "0")}`;
}
// Files one combined incident/concern report. Beyond the map-pin fields
// (reportType/title/comment/reporter) it carries the blotter fields entered in
// the "File an Incident" modal: complainant, contact, and — for interpersonal
// incident types only — respondent and witnesses. The incident date/time is
// always "now" (createdAt), so the modal shows it read-only instead of asking.
function gisAddCommunityReport(point, data) {
  const list = gisAllCommunityReports();
  // The signed-in role colors the pin (official vs resident) until the next
  // server sync replaces this optimistic record with the DB row.
  let sessionRole = "";
  try {
    sessionRole = (JSON.parse(localStorage.getItem("ibmdss.session")) || {}).role || "";
  } catch (e) {
    /* signed out */
  }
  const record = {
    id: data.serverId || gisNewId("rpt"),
    reporterRole: sessionRole,
    // When the report was already filed to the API (the incident modal does
    // this itself), reuse the server's id + case number so the pin, the DB
    // row, and the Blotter page all agree.
    caseNo: data.caseNo || gisNextCaseNo(list),
    point,
    noPin: !!data.noPin,
    reportType: data.reportType,
    title: data.title,
    comment: data.comment || "",
    reporter: data.reporter || null,
    complainant: data.complainant || data.reporter?.name || "",
    contact: data.contact || "",
    respondent: data.respondent || "",
    witnesses: data.witnesses || "",
    source: data.source || null,
    createdAt: Date.now(),
    resolved: false,
    resolvedAt: null,
  };
  gisReportsCache = list.concat([record]);
  gisSaveReportsCache();
  // Not filed yet (the map's own report tool) → file it to the DB now, then
  // swap in the server id + case number.
  if (!data.caseNo && typeof apiPost === "function") {
    let sessionAccountId = null;
    try {
      sessionAccountId =
        (JSON.parse(localStorage.getItem("ibmdss.session")) || {}).account_id || null;
    } catch (e) {
      /* signed out */
    }
    apiPost("/api/incidents", {
      report_type: record.reportType || "other",
      title: record.title || "Incident",
      narration: record.comment || record.title || "—",
      complainant_name: record.complainant || "Resident",
      contact: record.contact || null,
      respondent: record.respondent || null,
      witnesses: record.witnesses || null,
      lng: point[0],
      lat: point[1],
      account_id: sessionAccountId,
    })
      .then((res) => {
        record.id = res.id;
        record.caseNo = res.case_no;
        gisSaveReportsCache();
        if (typeof renderReportFeed === "function") renderReportFeed();
        Object.values(gisInstances).forEach((inst) => {
          if (inst && typeof inst.refreshAll === "function") inst.refreshAll();
        });
      })
      .catch((err) => {
        // Refused, not unreachable — most likely a pin outside the barangay
        // (routes/incidents.js checks every pin). Take the optimistic pin back
        // off the map and say why, rather than leave a report that was never
        // filed looking as if it had been.
        if (!(err && err.status >= 400 && err.status < 500)) return;
        gisReportsCache = gisAllCommunityReports().filter((r) => r !== record);
        gisSaveReportsCache();
        if (typeof renderReportFeed === "function") renderReportFeed();
        Object.values(gisInstances).forEach((inst) => {
          if (inst && typeof inst.refreshAll === "function") inst.refreshAll();
        });
        if (typeof showToast === "function") showToast(err.message, "<i data-icon=lock></i>");
      });
  }
  if (typeof logAudit === "function")
    logAudit(
      "INCIDENT_FILE",
      `Incident/concern "${record.title}" (${GIS_REPORT_TYPE_META[record.reportType]?.label || record.reportType || "general"}) filed as ${record.caseNo}${record.complainant ? " by " + record.complainant : ""}`,
      "info",
      "concern",
    );
  return record;
}
// The signed-in account, sent with every delete so the server can attribute
// the archive snapshot and the DB audit trigger to a real person.
function gisSessionAccountId() {
  try {
    return (JSON.parse(localStorage.getItem("ibmdss.session")) || {}).account_id || "";
  } catch (e) {
    return "";
  }
}

// Deleting a report is a soft delete: DELETE /api/incidents/:id snapshots the
// row into the shared Archive before removing it, so an Admin can restore it
// from the Archive page. The pin and the feed entry go immediately.
function gisDeleteCommunityReport(id) {
  const record = gisAllCommunityReports().find((r) => String(r.id) === String(id));
  gisReportsCache = gisAllCommunityReports().filter((r) => String(r.id) !== String(id));
  gisSaveReportsCache();
  if (gisIsServerId(id) && typeof apiDelete === "function")
    apiDelete("/api/incidents/" + id + "?account_id=" + gisSessionAccountId()).catch(() => {});
  if (typeof logAudit === "function")
    logAudit(
      "CONCERN_DELETE",
      `Resident concern "${record?.title || id}"${record?.caseNo ? " (" + record.caseNo + ")" : ""} deleted and moved to the Archive`,
      "warning",
      "concern",
    );
}
// Resolving a concern pin hides it from the map and the "Recent Community
// Reports" feed (which only shows active/unresolved pins) — it stays in the
// full history (View All modal) and can be reopened there. Global (not
// module-scoped) so the MIS page's feed/history modal can call it directly.
function gisSetCommunityReportResolved(id, resolved) {
  const list = gisAllCommunityReports();
  const record = list.find((r) => String(r.id) === String(id));
  if (!record) return;
  record.resolved = !!resolved;
  record.resolvedAt = resolved ? Date.now() : null;
  gisReportsCache = list;
  gisSaveReportsCache();
  // Same status transition the MIS blotter page uses.
  if (gisIsServerId(id) && typeof apiPatch === "function")
    apiPatch("/api/incidents/" + id, { status: resolved ? "resolved" : "open" }).catch(() => {});
  if (typeof logAudit === "function")
    logAudit(
      resolved ? "CONCERN_RESOLVE" : "CONCERN_REOPEN",
      `Resident concern "${record.title}" marked as ${resolved ? "resolved" : "reopened"}`,
      "info",
      "concern",
    );
}
// Permanently drops every resolved concern (the "Clear Resolved" action in
// the history modal) — including their DB rows. Active reports are
// untouched. Returns the number removed. Irreversible — callers confirm
// first; the DB audit trigger keeps each deleted row's snapshot.
function gisClearResolvedCommunityReports() {
  const list = gisAllCommunityReports();
  const kept = list.filter((r) => !r.resolved);
  const removed = list.length - kept.length;
  if (typeof apiDelete === "function")
    list
      .filter((r) => r.resolved && gisIsServerId(r.id))
      .forEach((r) =>
        apiDelete("/api/incidents/" + r.id + "?account_id=" + gisSessionAccountId()).catch(() => {}),
      );
  gisReportsCache = kept;
  gisSaveReportsCache();
  if (removed > 0 && typeof logAudit === "function")
    logAudit("CONCERN_PURGE", `${removed} resolved resident concern${removed === 1 ? "" : "s"} permanently cleared`, "warning", "concern");
  return removed;
}

// Compact relative timestamp for report cards/feeds ("5m ago", "2d ago"...).
function gisTimeAgo(ts) {
  if (!ts) return "";
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// "View in Blotter" on a report pin's card. The Blotter page has no map of its
// own, so the handoff is the mirror image of its "View on Map": stash the
// report id for the next page and go there. js/pages/incidents.js reads it on
// arrival, opens the report's full record and pages its table to the row.
const GIS_OPEN_INCIDENT_KEY = "ibmdss.openIncident";
function gisOpenInBlotter(id) {
  try {
    sessionStorage.setItem(GIS_OPEN_INCIDENT_KEY, String(id));
  } catch (e) {
    /* storage disabled — the Blotter still opens, just not on this report */
  }
  if (typeof nav === "function") nav(null, "incidents");
}

// ───────── Projection helpers ─────────
// Great-circle distance in meters — used by the measurement tool.
function gisHaversineMeters([lng1, lat1], [lng2, lat2]) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Compact single-unit form (used for the on-map label).
function gisFormatDistance(meters) {
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(2)} km`;
}

// Full multi-unit breakdown (used by the measure hint, which renders each
// unit as its own chip).
function gisFormatDistanceParts(meters) {
  const m = Math.round(meters);
  const km = (meters / 1000).toFixed(2);
  const ft = Math.round(meters * 3.28084);
  const mi = (meters / 1609.344).toFixed(2);
  const yd = Math.round(meters * 1.09361);
  return [`${m} m`, `${km} km`, `${ft} ft`, `${yd} yd`, `${mi} mi`];
}

// Equirectangular projection of lon/lat into a 0..1000 x 0..1000 SVG box,
// preserving aspect ratio based on the boundary's bounding box.
function gisBuildProjector(bbox) {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const lngSpan = maxLng - minLng || 0.001;
  const latSpan = maxLat - minLat || 0.001;
  const padding = 0.12; // fractional padding around the shape
  const vbSize = 1000;
  const usable = vbSize * (1 - padding * 2);

  // Correct for latitude distortion so the shape isn't stretched
  const midLat = (minLat + maxLat) / 2;
  const lngScale = Math.cos((midLat * Math.PI) / 180);
  const adjustedLngSpan = lngSpan * lngScale;
  const scale = usable / Math.max(adjustedLngSpan, latSpan);

  const drawWidth = adjustedLngSpan * scale;
  const drawHeight = latSpan * scale;
  const offsetX = (vbSize - drawWidth) / 2;
  const offsetY = (vbSize - drawHeight) / 2;

  function project(lng, lat) {
    const x = offsetX + (lng - minLng) * lngScale * scale;
    const y = offsetY + (maxLat - lat) * scale; // flip Y (north = up)
    return [x, y];
  }

  project.invert = function ([x, y]) {
    const lng = (x - offsetX) / (lngScale * scale) + minLng;
    const lat = maxLat - (y - offsetY) / scale;
    return [lng, lat];
  };

  return project;
}

function gisComputeBBox(geojson) {
  let minLng = Infinity,
    minLat = Infinity,
    maxLng = -Infinity,
    maxLat = -Infinity;

  function walk(coords) {
    if (typeof coords[0] === "number") {
      const [lng, lat] = coords;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    } else {
      coords.forEach(walk);
    }
  }

  geojson.features.forEach((f) => walk(f.geometry.coordinates));
  return [minLng, minLat, maxLng, maxLat];
}

// Ray-casting point-in-polygon test against a single linear ring
// ([lng,lat] pairs). Used to tell barangay features from the buffered
// surroundings the extractor now includes past the border.
function gisPointInRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

// Outer ring (or line) of a geometry, for the inside/outside test.
function gisGeometryOuterRing(geometry) {
  return geometry.type === "Polygon"
    ? geometry.coordinates[0]
    : geometry.type === "LineString"
      ? geometry.coordinates
      : geometry.coordinates[0]?.[0] || [];
}

function gisPolygonToPath(coordinates, project) {
  // coordinates: array of linear rings (first = outer, rest = holes)
  return coordinates
    .map((ring) => {
      const pts = ring.map(([lng, lat]) => project(lng, lat));
      return "M" + pts.map((p) => p.join(",")).join("L") + "Z";
    })
    .join(" ");
}

function gisLineToPath(coordinates, project) {
  const pts = coordinates.map(([lng, lat]) => project(lng, lat));
  return "M" + pts.map((p) => p.join(",")).join("L");
}

function gisGeometryToPath(geometry, project) {
  if (geometry.type === "Polygon") {
    return gisPolygonToPath(geometry.coordinates, project);
  }
  if (geometry.type === "MultiPolygon") {
    return geometry.coordinates
      .map((poly) => gisPolygonToPath(poly, project))
      .join(" ");
  }
  if (geometry.type === "LineString") {
    return gisLineToPath(geometry.coordinates, project);
  }
  if (geometry.type === "MultiLineString") {
    return geometry.coordinates
      .map((line) => gisLineToPath(line, project))
      .join(" ");
  }
  return "";
}

// Caps max zoom to the scale of the map's own features (buildings), rather
// than an arbitrary constant — so "fully zoomed in" lands on individual
// building footprints instead of empty over-magnified space either way.
function gisComputeMaxZoom(buildingsGeojson, project) {
  const DEFAULT_MAX = 8;
  const TARGET_SIZE = 70; // desired on-screen size (SVG units) of a typical building at max zoom
  if (!buildingsGeojson || !buildingsGeojson.features?.length) return DEFAULT_MAX;

  const sizes = buildingsGeojson.features
    .map((f) => {
      const ring = f.geometry?.coordinates?.[0];
      if (!ring) return null;
      const pts = ring.map(([lng, lat]) => project(lng, lat));
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    })
    .filter((s) => s && s > 0)
    .sort((a, b) => a - b);

  if (!sizes.length) return DEFAULT_MAX;

  const median = sizes[Math.floor(sizes.length / 2)];
  const computed = TARGET_SIZE / median;
  return Math.min(Math.max(computed, 4), 40);
}

// ───────── Main init ─────────
// Builds in flight, by target id: { node, promise }.
//
// initGisMap() is async and does not record its instance until the very end,
// several awaits later. Two calls for the same element therefore both got
// past the "is one cached?" check and both built a map — and because the
// filter row is a SIBLING of the map container rather than inside it, the
// second build's controls landed beside the first's instead of replacing
// them. That is the doubled toolbar: one Barangay Map card wearing two sets
// of Map Layers / Building Type / Classification / Search / Report Incident.
//
// It took two renders of the same page to see it, which the GIS page does
// routinely: loadDeletePermissions() in js/shell.js repaints the page when
// the permission answer arrives after the first paint.
const gisPendingInits = {};

async function initGisMap(targetId, opts = {}) {
  const el = document.getElementById(targetId);
  if (!el) return;
  // Keyed on the NODE, not just the id: a page that repaints through
  // setContent() puts a brand new element under the same id, and that one
  // does need its own map. Sharing the promise there would hand back an
  // instance built into the detached node.
  const inFlight = gisPendingInits[targetId];
  if (inFlight && inFlight.node === el) return inFlight.promise;

  const promise = gisBuildMap(targetId, opts);
  gisPendingInits[targetId] = { node: el, promise };
  try {
    return await promise;
  } finally {
    if (gisPendingInits[targetId] && gisPendingInits[targetId].promise === promise)
      delete gisPendingInits[targetId];
  }
}

// The loader a map shows while its layer files arrive (styled by css/gis.css
// in the MIS and by its copy in css/landing.css on the public page). A
// resident's map — opts.anonymous: the landing page's map and the incident
// form's pin map — says it in the page's language; the MIS's own maps stay
// English with the rest of the MIS. incident-report.js also calls this, to
// put the loader up the moment its form opens.
function gisLoadingMarkup(translate) {
  let text = "Drawing the barangay map…";
  if (translate && typeof L !== "undefined" && L && typeof L.t === "function")
    text = L.t("mapLoading") || text;
  const span = document.createElement("span");
  span.textContent = text;
  return (
    '<div class="gis-map-loading"><span class="gis-map-loading-bar"></span>' +
    span.outerHTML +
    "</div>"
  );
}

async function gisBuildMap(targetId, opts = {}) {
  const container = document.getElementById(targetId);
  if (!container) return;

  // The boundary, the buildings, the roads, the water and the vegetation are
  // five files, and until they arrive this element is a flat coloured block —
  // which looks exactly like a map that failed to draw. Say what is happening
  // instead. gisCreateMap() overwrites the whole container when it builds the
  // map, so there is nothing to clean up; a cached instance returns before
  // this, and so never flickers.
  if (!gisInstances[targetId] || !container.classList.contains("gis-custom-map")) {
    container.innerHTML = gisLoadingMarkup(!!opts.anonymous);
  }

  // One-time write-back of any old-shape {category} building tags.
  gisMigrateBuildingTags();

  // Reconcile the whole map state with the shared DB (pull server features /
  // push local-only ones) and pick up each household's resident count and
  // derived classification, then repaint so the merged data — including the
  // colour a household takes from its residents — shows without a reload.
  Promise.all([gisSyncMapState(), gisLoadHouseholdMembers()]).then(() => {
    if (gisInstances[targetId] && typeof gisInstances[targetId].refreshAll === "function")
      gisInstances[targetId].refreshAll();
    // ...and tell the page around the map, whose own numbers came from these
    // same stores while they were still empty.
    gisNotifyMapDataReady();
  });

  // A cached instance is only reusable if it was built into THIS element.
  // A page that repaints itself through setContent() hands us a brand new node
  // under the same id, while the cached instance still holds the detached one
  // — its layers, toolbar and listeners all orphaned, so the "reused" map
  // would render into nothing. gisCreateMap stamps the class below, so its
  // absence is proof the node was replaced.
  if (gisInstances[targetId] && !container.classList.contains("gis-custom-map")) {
    delete gisInstances[targetId];
  }

  // Always recenter to the fitted view when a map is (re)opened, even if an
  // instance is already cached (e.g. reopening the "Open Full Map" modal).
  if (gisInstances[targetId]) {
    gisInstances[targetId].resetView();
    gisInstances[targetId].refreshAll();
    return gisInstances[targetId];
  }

  const geojson = await gisFetchBaseLayer("boundary", GIS_BOUNDARY_URL, "boundary");
  if (!geojson) {
    container.innerHTML =
      '<div class="gis-load-error">Unable to load map boundary data.</div>';
    console.error("[gis-map] failed to load boundary geojson");
    return;
  }

  const [buildingsGeojson, roadsGeojson, waterGeojson, vegetationGeojson] = await Promise.all([
    gisFetchBaseLayer("buildings", GIS_BUILDINGS_URL, "buildings"),
    gisFetchBaseLayer("roads", GIS_ROADS_URL, "roads"),
    gisFetchBaseLayer("water", GIS_WATER_URL, "water"),
    gisFetchBaseLayer("vegetation", GIS_VEGETATION_URL, "vegetation"),
  ]);

  const bbox = gisComputeBBox(geojson);
  const project = gisBuildProjector(bbox);
  const maxZoom = gisComputeMaxZoom(buildingsGeojson, project);

  const instance = gisCreateMap(
    container,
    geojson,
    { buildingsGeojson, roadsGeojson, waterGeojson, vegetationGeojson },
    project,
    maxZoom,
    opts,
  );
  // Only publish a map that is still on the page. A build superseded while it
  // was fetching its layers has drawn into a node the page has since thrown
  // away; caching it would hand every later caller a map rendering into
  // nothing.
  if (container.isConnected) gisInstances[targetId] = instance;
  return instance;
}

function gisCreateMap(container, geojson, layers, project, maxZoom, opts) {
  const { buildingsGeojson, roadsGeojson, waterGeojson, vegetationGeojson } = layers;
  // Editing (Edit Mode, draw/ping tools, tagging, delete, cut) is a staff-only
  // MIS capability — public/resident-facing embeds of this same map component
  // must never get the button that unlocks it. Opt in per initGisMap() call.
  const editable = !!opts.editable;

  // Anonymous embeds (the public landing-page map) keep tagged households
  // private: no household names, no vulnerable-classification tag/filter/color,
  // and no reporter names on community-concern pins — only the generic
  // "Household" type tag survives. Opt in per initGisMap() call.
  const anonymous = !!opts.anonymous;

  // Minimal embeds (the "File an Incident / Concern" modal's pick-a-location
  // map) drop the layer-toggle/filter controls and the legend overlay so the
  // map itself gets the full width — the resident only needs to drop a pin.
  const minimal = !!opts.minimal;

  // Heat-map embeds (the Analytics "Incident Hotspots" card) paint a report
  // density cloud over the base map and fade the base layers behind it, so the
  // eye goes to the clusters rather than to the buildings.
  const heatmap = !!opts.heatmap;
  if (heatmap) container.classList.add("gis-heat-mode");

  // Staff and resident maps get the top-left viewing aids — Measure, and the
  // outside-the-border toggle. Neither changes the map, so neither needs Edit
  // Mode. The anonymous public map, the incident modal's pick-a-spot map and
  // the Analytics heat map (already clipped to the border) go without.
  const viewTools = !anonymous && !minimal && !heatmap;

  // Report cards link through to the Blotter's full record wherever the MIS
  // navigation (nav() in js/shell.js) is loaded. The anonymous public map and
  // the incident modal's pick map get no link.
  const blotterLinks = !anonymous && typeof nav === "function";
  const blotterBtnHtml = `<button type="button" class="gis-popup-action gis-popup-blotter" data-gis-report-blotter>${gisIcon("fileText")} View in Blotter</button>`;

  // The extractor includes surroundings a few hundred meters past the border
  // for context. A feature counts as part of the barangay if ANY part of it
  // touches the boundary — only features entirely outside render faded and
  // non-interactive, and stay out of stats and filters. Staff-drawn (custom)
  // features always count as inside so they stay editable.
  const boundaryRing = geojson.features[0].geometry.coordinates[0];
  const insideCache = new Map();
  function featureInsideBoundary(feature) {
    if (feature.properties.custom) return true;
    const id = feature.properties.id;
    if (insideCache.has(id)) return insideCache.get(id);
    const ring = gisGeometryOuterRing(feature.geometry);
    // Any feature vertex inside the boundary…
    let inside = ring.some((pt) => gisPointInRing(pt, boundaryRing));
    // …or, for a shape straddling the border with no vertex inside, any
    // boundary vertex inside the feature's own polygon.
    if (!inside && feature.geometry.type === "Polygon") {
      inside = boundaryRing.some((pt) => gisPointInRing(pt, ring));
    }
    insideCache.set(id, inside);
    return inside;
  }

  const state = {
    typeFilter: "all", // building-type filter (government/business/households)
    sectorFilter: "all", // household-classification filter (seniors/pwd/…)
    showBuildings: true,
    showRoads: true,
    showWater: true,
    showVegetation: true,
    showHazard: true,
    showConstruction: true,
    showAccidents: true,
    showReports: true,
    showOutside: viewTools ? gisReadShowOutside() : true, // features past the barangay border (top-left toggle)
    focusReportId: null, // report id arrived at via focusReport() — drawn and ringed even when resolved
    focusHazardId: null, // hazard zone flyToHazard() just landed on — ringed for a moment
    showHeat: heatmap, // report-density cloud (Analytics hotspot card)
    heatType: "all", // report type the density cloud counts ("all" = every type)
    reportMode: false, // resident "place a community report" one-shot mode
    pendingReporter: null, // reporter details captured when report mode was armed
    pickMode: false, // lightweight "pick a location" mode for the incident modal's embedded map
    pickCallback: null, // called with [lng, lat] each time a spot is picked
    pickPoint: null, // the currently-picked [lng, lat], drawn as a marker
    editMode: false,
    drawTool: null, // null | 'building' | 'building-move' | 'road' | 'vegetation' | 'construction' | 'hazard-ping' | 'accident-ping' | 'vegetation-cut'
    moveBuildingId: null, // building picked up by the 'building-move' tool
    moveBuildingIsCustom: false, // ...and whether it was drawn in-app (see gisSetBuildingGeom)
    drawSubtype: null, // the specific type picked in the draw panel (e.g. 'flood' for a hazard ping)
    drawShape: "freeform", // 'freeform' | 'square' — how area tools (building/vegetation/construction) trace their outline
    squareRotation: 0, // radians the square preview is rotated by before it's confirmed
    squareHover: null, // [lng, lat] live opposite corner while the second click is still pending
    drawPoints: [],
    pingCenter: null, // { lng, lat, localX, localY } while mid-sizing a hazard ping
    pingRadius: 0,
    cutTargetVegId: null, // vegetation id being trimmed while drawTool === 'vegetation-cut'
    groupSelect: false, // multi-select mode: building clicks toggle membership instead of opening the popup
    groupSelection: new Set(), // building ids (as strings) picked while groupSelect is on
    groupEditId: null, // when re-opening an existing group: its groupId, so saving keeps the same group
    groupSeedTag: null, // the existing group's tag, to prefill the form when editing membership
    zoom: 1,
    panX: 0,
    panY: 0,
  };

  // ───────── Pin drop animation bookkeeping ─────────
  // A pin animates the first time this map draws it and never again: every
  // other redraw (a pan, a zoom, a filter, a background sync) must leave the
  // pins already on the map sitting still. The first render after the map
  // loads is treated as "already there" too — a freshly opened map should not
  // rain forty pins onto the barangay.
  const seenReportPins = new Set();
  const seenAccidentPins = new Set();
  let pinsFirstPass = true;
  // The pick-a-location marker has no id — it is one marker that moves — so it
  // is tracked by position instead.
  let lastPickPinKey = null;

  function pinIsNew(seen, id) {
    const key = String(id);
    if (seen.has(key)) return false;
    seen.add(key);
    return !pinsFirstPass;
  }

  const MIN_POINTS = { building: 3, road: 2, vegetation: 3, construction: 3, "vegetation-cut": 3, measure: 1, "building-move": 3 };
  // Area tools that can also be traced as a rotatable box instead of a freeform
  // polygon (the "Square" shape option). Lines (road) and points (pings) can't.
  const SQUARE_TOOLS = new Set(["building", "vegetation", "construction"]);
  const AREA_HINT =
    "Click to place points. Drag a point to move it, click a point to remove it, drag inside the shape to move it, or use the handle above it to rotate. Use Finish when done.";
  const DRAW_HINTS = {
    building: AREA_HINT,
    road: "Click to place points. Drag a point to move it, or click a point to remove it. Use Finish when done.",
    vegetation: AREA_HINT,
    construction: AREA_HINT,
    "hazard-ping": "Click to set the center, move to size it, click again to confirm.",
    "accident-ping": "Click the map once to mark an accident.",
    "vegetation-cut": "Trace the area to remove from this vegetation zone, then Finish.",
    square: "Click two opposite corners. Drag a corner to resize, the handle to rotate, or inside to move, then Finish.",
    "building-move": "Click a building to pick it up.",
    "building-move-picked":
      "Drag inside it to move, drag a point to reshape, or use the handle above it to rotate. Finish to save, Cancel to put it back.",
  };
  const isSquareMode = () => state.drawShape === "square" && SQUARE_TOOLS.has(state.drawTool);
  // The hint pill along the map's bottom edge (refreshMapHint) — for the modes
  // that are not dock tools, and so have no hint box of their own.
  // Translate a resident-facing string, falling back to the English given
  // here: the engine is loaded on pages that may not carry the dictionary, and
  // a missing translation must not blank a hint out.
  function gisSay(key, english) {
    if (typeof L === "undefined" || !L || typeof L.t !== "function") return english;
    const out = L.t(key);
    return out || english;
  }

  const MAP_HINTS = {
    // `report` and `measure` are staff drawing tools and stay English with the
    // rest of the MIS; `pick` is what a resident filing an incident reads, so
    // it is looked up when the hint is written rather than fixed here.
    report: "Click the spot on the map where the concern is located — Esc to cancel.",
    pick: "Click the spot on the map where the incident happened.",
    measure: "Click to add points · drag a point to move it · click a point to remove it · Esc to stop",
  };

  const defsId = "gis-defs-" + gisDefsCounter++;
  const hazardGradientDefs = Object.entries(GIS_HAZARD_TYPE_META)
    .map(
      ([key, meta]) => `
    <radialGradient id="${defsId}-grad-${key}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${meta.color}" stop-opacity="0.55"/>
      <stop offset="65%" stop-color="${meta.color}" stop-opacity="0.25"/>
      <stop offset="100%" stop-color="${meta.color}" stop-opacity="0"/>
    </radialGradient>`,
    )
    .join("");
  const constructionStripeDef = `
    <pattern id="${defsId}-construction-stripe" width="5" height="5" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
      <rect width="5" height="5" fill="#111"/>
      <rect width="2.5" height="5" fill="#facc15"/>
    </pattern>`;


  // The filter row's three dropdowns — Building Type, Household
  // Classification, and Map Layers — all share the same button-plus-panel
  // design and are injected into the host page's `.gis-filter-row`
  // (immediately before the map container) when one is present. Falls back
  // to the map's own toolbar if a host page doesn't provide a filter row.
  const choiceDropdownHtml = (kind, defaultLabel, iconName, allLabel, meta) => `
    <div class="gis-elements-dropdown gis-choice-dropdown" data-gis-choice="${kind}">
      <button type="button" class="gis-elements-btn" title="Filter buildings by ${defaultLabel.toLowerCase()}">${gisIcon(iconName)} <span data-gis-choice-label>${defaultLabel}</span> <span class="gis-elements-caret">▾</span></button>
      <div class="gis-elements-panel" hidden>
        <button type="button" class="gis-filter-btn gis-choice-option active" data-value="all">${gisIcon("layers")} ${allLabel}</button>
        ${Object.entries(meta)
          .map(
            ([key, m]) =>
              `<button type="button" class="gis-filter-btn gis-choice-option" data-value="${key}">${gisIcon(m.icon)} ${m.label}</button>`,
          )
          .join("")}
      </div>
    </div>
  `;
  const typeFilterHtml = choiceDropdownHtml(
    "type", "Building Type", "building", "All Building Types", GIS_BUILDING_TYPE_META,
  );
  const sectorFilterHtml = choiceDropdownHtml(
    "sector", "Classification", "home", "All Classifications", GIS_HOUSEHOLD_SUBCAT_META,
  );

  const layerToggleButtonsHtml = `
    <div class="gis-elements-dropdown" data-gis-elements-dropdown>
      <button type="button" class="gis-elements-btn" data-gis-elements-open title="Choose which layers are visible on the map">${gisIcon("layers")} Map Layers <span class="gis-elements-caret">▾</span></button>
      <div class="gis-elements-panel" data-gis-elements-panel hidden>
        <button type="button" class="gis-filter-btn gis-layer-toggle active" data-gis-vegetation-toggle title="Toggle grass/farmland/forest">${gisIcon("wheat")} Vegetation</button>
        <button type="button" class="gis-filter-btn gis-layer-toggle active" data-gis-water-toggle title="Toggle rivers/water">${gisIcon("droplet")} Water</button>
        <button type="button" class="gis-filter-btn gis-layer-toggle active" data-gis-roads-toggle title="Toggle roads">${gisIcon("road")} Roads</button>
        <button type="button" class="gis-filter-btn gis-layer-toggle active" data-gis-buildings-toggle title="Toggle building outlines">${gisIcon("building")} Buildings</button>
        <button type="button" class="gis-filter-btn gis-layer-toggle active" data-gis-hazard-toggle title="Toggle hazard zones">${gisIcon("warningTriangle")} Hazard</button>
        <button type="button" class="gis-filter-btn gis-layer-toggle active" data-gis-construction-toggle title="Toggle construction areas">${gisIcon("cone")} Construction</button>
        <button type="button" class="gis-filter-btn gis-layer-toggle active" data-gis-reports-toggle title="Toggle incident report pins">${gisIcon("pin")} Reports</button>
      </div>
    </div>
  `;

  // "Pin Settings" — beside Report Incident on the map editor's map. It sets
  // which kinds of incident pin the PUBLIC front-page map shows; this map and
  // every other staff map keep showing all of them. A row per report type,
  // shown (gold check) or hidden, saved together with one press so a change
  // to the public site is deliberate. Only on editable maps: saving takes the
  // same 'map_edit' row of the Role Access Matrix as drawing on the map.
  const pinSettingsHtml = `
    <div class="gis-elements-dropdown gis-pin-settings" data-gis-pin-settings>
      <button type="button" class="gis-elements-btn gis-pin-settings-btn" title="Choose which incident pins the front page map shows" aria-haspopup="true">${gisIcon("toggleEye")} Pin Settings <span class="gis-pin-settings-badge" data-gis-pins-badge hidden></span><span class="gis-elements-caret">▾</span></button>
      <div class="gis-elements-panel gis-pin-settings-panel" hidden>
        <div class="gis-pin-settings-head">
          <div class="gis-pin-settings-title">Front page map</div>
          <div class="gis-pin-settings-sub">Choose which incident pins visitors see on the public map. Staff maps always show every pin.</div>
        </div>
        <div class="gis-pin-settings-quick">
          <button type="button" class="gis-pin-settings-link" data-gis-pins-all>Show all</button>
          <button type="button" class="gis-pin-settings-link" data-gis-pins-none>Hide all</button>
        </div>
        <div class="gis-pin-settings-list" data-gis-pins-list>
          ${Object.entries(GIS_REPORT_TYPE_META)
            .map(
              ([key, m]) =>
                `<button type="button" class="gis-filter-btn gis-layer-toggle active" data-gis-pin-type="${key}" aria-pressed="true">${gisIcon(m.icon)} ${m.label}</button>`,
            )
            .join("")}
        </div>
        <div class="gis-pin-settings-foot">
          <span class="gis-pin-settings-status" data-gis-pins-status role="status"></span>
          <button type="button" class="btn btn-sm btn-primary" data-gis-pins-save disabled>Save</button>
        </div>
      </div>
    </div>
  `;

  // Household search — looks up tagged buildings by name and pans/zooms to
  // the match. Available on every embed (not just editable ones); mounted
  // alongside the layer toggles since both live in the host's filter row.
  const searchHtml = `
    <div class="gis-search-wrap" data-gis-search-wrap>
      ${gisIcon("search", "gis-search-icon")}
      <input type="text" class="gis-search-input" data-gis-search-input placeholder="Search tagged household…" autocomplete="off" />
      <div class="gis-search-results" data-gis-search-results hidden></div>
    </div>
    ${
      // Staff file accidents/incidents through the same unified report flow
      // (replaces the retired Accident Ping edit tool). Hidden on anonymous
      // public embeds — visitors use the services modal instead.
      !anonymous
        ? `<button type="button" class="gis-filter-btn gis-report-incident-btn" data-gis-report-incident title="File an incident report pinned on this map">${gisIcon("siren")} Report Incident</button>`
        : ""
    }
    ${editable ? pinSettingsHtml : ""}
  `;

  // Edit controls sit inline with the zoom buttons; the drawing tools live
  // in a panel that pops up from the map's bottom-right corner while Edit
  // Mode is on. Each element expands into its specific types (a hazard ping
  // is picked as Flood/Landslide/…, a road as Major/Local/…), so the pin
  // form afterwards never needs a type selector.
  //
  // Mark Hazard sits in this same row, next to Edit Mode, because marking a
  // hazard was otherwise four clicks into a dock that is invisible until you
  // already know it is there — Edit Mode, "Add to Map", Hazard Ping, then a
  // type — for the one thing on this map somebody does in a hurry. Out here
  // it needs no Edit Mode: the two-click ping and the form behind it are
  // unchanged, and the form asks for the hazard type itself when none was
  // picked up front.
  //
  // Turning Edit Mode ON hides it again, because the dock that opens carries
  // the same tool, with its type list: one control for the job at a time, and
  // this one is the lesser of the two while the dock is up.
  //
  // Editable-only either way. Drawing on the map is the 'map_edit' row of the
  // Role Access Matrix and the server refuses the write without it, so a role
  // that cannot edit the map never sees either button.
  const editControlsHtml = editable
    ? `
      <button type="button" class="gis-toolbar-btn gis-deselect-btn" data-gis-deselect-tool title="Deselect current tool (Esc)" hidden>${gisIcon("cancelX")} Deselect</button>
      <button type="button" class="gis-toolbar-btn gis-mark-hazard-btn" data-gis-mark-hazard aria-pressed="false" aria-label="Mark hazard area" title="Mark a hazard area on the map — click the center, then click again to size it">${gisIcon("warningTriangle")}<span class="gis-tool-label">Mark Hazard</span></button>
      <button type="button" class="gis-toolbar-btn gis-edit-toggle-btn" data-gis-edit-toggle aria-label="Toggle map editing" title="Toggle map editing">${gisIcon("edit")}<span class="gis-tool-label">Edit Mode</span></button>`
    : "";

  const drawGroups = [
    // "none" draws a plain footprint and skips the tag form entirely — it's a
    // draw-panel-only option, deliberately absent from GIS_BUILDING_TYPE_META
    // so it never shows up in filters, legends, or the tag form.
    {
      tool: "building",
      label: "Building",
      icon: "building",
      types: { ...GIS_BUILDING_TYPE_META, none: { label: "No Tag (outline only)", icon: "building" } },
    },
    { tool: "road", label: "Road", icon: "road", types: GIS_ROAD_TYPE_META },
    { tool: "vegetation", label: "Vegetation", icon: "wheat", types: GIS_VEGETATION_KIND_META },
    // Construction retired as a DRAWING tool: no new construction areas can be
    // traced from here. Everything else about them stays — areas already on
    // the map still render, still answer a hover and a click, still carry
    // their Map Layers toggle and legend entry, and can still be deleted in
    // edit mode. Only the way to create more is gone.
    // Accident pings retired: accidents are filed as incident reports via
    // the map's "Report Incident" button and show as regular report pins.
    { tool: "hazard-ping", label: "Hazard Ping", icon: "warningTriangle", types: GIS_HAZARD_TYPE_META },
    // Not "add" so much as "put right": the traced base layer does not always
    // agree with where a house actually stands, and re-drawing a building from
    // scratch to correct it loses its tag, its household and its residents.
    { tool: "building-move", label: "Move Building", icon: "hand", types: null },
    // Measure Distance is not here. Measuring adds nothing to the map, so it
    // lives in the top-left corner (toggleMeasure) and works with Edit Mode off.
  ];
  const drawPanelHtml = editable
    ? `
      <div class="gis-draw-dock" data-gis-draw-panel hidden>
        <div class="gis-draw-dock-col gis-draw-dock-side">
          <div class="gis-draw-panel gis-draw-actions-panel" data-gis-actions-panel hidden>
            <button type="button" class="gis-draw-action-btn gis-draw-finish" data-gis-draw-finish hidden>${gisIcon("check")} Finish</button>
            <button type="button" class="gis-draw-action-btn gis-draw-cancel" data-gis-draw-cancel hidden>${gisIcon("cancelX")} Cancel</button>
          </div>
          <div class="gis-draw-panel gis-draw-shape-panel" data-gis-shape-panel hidden>
            <div class="gis-draw-panel-title">${gisIcon("square")} Shape</div>
            <div class="gis-draw-shape-opts">
              <button type="button" class="gis-draw-shape-btn" data-gis-shape="freeform">${gisIcon("edit")} Freeform</button>
              <button type="button" class="gis-draw-shape-btn" data-gis-shape="square">${gisIcon("square")} Square</button>
            </div>
          </div>
          <div class="gis-draw-panel gis-draw-types-panel" data-gis-types-panel hidden>
            <div class="gis-draw-panel-title" data-gis-types-title></div>
            <div class="gis-draw-types" data-gis-types-list></div>
          </div>
        </div>
        <div class="gis-draw-dock-col">
          <div class="gis-draw-panel gis-draw-hint" hidden></div>
          <div class="gis-draw-panel gis-draw-main-panel">
            <div class="gis-draw-panel-title">${gisIcon("edit")} Add to Map</div>
            ${drawGroups
              .map((g) => {
                if (!g.types) {
                  return `<button type="button" class="gis-draw-btn" data-gis-draw-tool="${g.tool}">${gisIcon(g.icon)} ${g.label}</button>`;
                }
                return `<button type="button" class="gis-draw-btn" data-gis-draw-group="${g.tool}">${gisIcon(g.icon)} ${g.label} <span class="gis-elements-caret">◂</span></button>`;
              })
              .join("")}
          </div>
        </div>
      </div>`
    : "";

  // The top-left viewing aids. The outside toggle's icon and label are filled
  // in by syncOutsideBtn(), since both flip with the state.
  const viewToolsHtml = viewTools
    ? `
    <div class="gis-map-tools-left">
      <button type="button" class="gis-toolbar-btn gis-measure-btn" data-gis-measure aria-pressed="false" aria-label="Measure distance" title="Measure a distance — click points on the map (Esc to stop)">${gisIcon("ruler")}<span class="gis-tool-label">Measure</span></button>
      <button type="button" class="gis-toolbar-btn gis-outside-btn" data-gis-outside-toggle></button>
    </div>`
    : "";

  container.classList.add("gis-custom-map");
  // Per-instance so two embeds on one page cannot collide on the clip id.
  const boundaryClipId = `gis-boundary-clip-${Math.random().toString(36).slice(2, 9)}`;
  const boundaryPathD = gisGeometryToPath(geojson.features[0].geometry, project);
  container.innerHTML = `
    <div class="gis-map-toolbar">
      <div class="gis-toolbar-row">
        <button type="button" class="gis-zoom-btn" data-gis-zoom="in" title="Zoom in">${gisIcon("zoomIn")}</button>
        <button type="button" class="gis-zoom-btn" data-gis-zoom="out" title="Zoom out">${gisIcon("zoomOut")}</button>
        <button type="button" class="gis-zoom-btn" data-gis-zoom="reset" title="Reset view">${gisIcon("refresh")}</button>
        ${editControlsHtml}
      </div>
    </div>
    ${viewToolsHtml}
    <div class="gis-svg-wrap">
      <svg class="gis-svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid meet">
        <defs>${hazardGradientDefs}${constructionStripeDef}
          <!-- Clips the base layers to the barangay outline. The OSM import
               deliberately carries some surrounding context (roads and
               buildings just outside the boundary) because it helps orient a
               reader on the full map — but on the analytics hotspot card that
               context is noise around the shape being measured. Clipping is
               done here rather than by filtering features so nothing has to be
               recomputed: the same paths simply stop at the border.
               The id is per-instance; two maps can share a page. -->
          <clipPath id="${boundaryClipId}">
            <path d="${boundaryPathD}"></path>
          </clipPath>
        </defs>
        <g class="gis-svg-viewport">
          <path class="gis-boundary" d="${boundaryPathD}"></path>
          <g class="gis-base-layers"${heatmap ? ` clip-path="url(#${boundaryClipId})"` : ""}>
          <g class="gis-vegetation-layer"></g>
          <g class="gis-water-layer"></g>
          <g class="gis-hazard-layer"></g>
          <g class="gis-construction-layer"></g>
          <g class="gis-roads-layer"></g>
          <g class="gis-buildings-layer"></g>
          </g>
          <!-- The barangay outline, drawn a second time ON TOP of the base
               layers. The first copy (above) is there for the land tint
               underneath everything; this one is the border itself.
               SVG paints in document order, so a wood or a field that runs
               past the boundary — and several of them do, the extractor keeps
               a few hundred metres of surroundings — was painted over the
               border and swallowed whole stretches of it. Stroke only, and
               inert, so it changes nothing but what can be seen. -->
          <path class="gis-boundary-edge" d="${boundaryPathD}"></path>
          <!-- Density cloud: over the base map so it reads, under the pins so
               an individual report can still be clicked through it. Clipped to
               the boundary in heatmap mode — a cloud spilling past
               the border implies density outside the barangay, which is not
               something this card is measuring. -->
          <g class="gis-heat-layer"${heatmap ? ` clip-path="url(#${boundaryClipId})"` : ""}></g>
          <g class="gis-accidents-layer"></g>
          <g class="gis-reports-layer"></g>
          <g class="gis-draw-preview-layer"></g>
        </g>
      </svg>
      <div class="gis-popup" hidden></div>
      <div class="gis-pin-form" hidden></div>
      <div class="gis-report-hint" hidden></div>
      <!-- Shown only while a pin is being placed (report or pick mode).
           Drops the pin on where the phone says you are, instead of
           making somebody find their own roof on a map of roofs. -->
      <button type="button" class="gis-locate-btn" data-gis-locate hidden>
        ${gisIcon("pin")}<span data-i18n="locateUseMine">Use my location</span>
      </button>
      ${editable ? `
      <div class="gis-group-dock" data-gis-group-dock hidden>
        <span class="gis-group-dock-count" data-gis-group-count></span>
        <button type="button" class="btn btn-sm btn-gold" data-gis-group-tag>${gisIcon("layers")} Tag Group</button>
        <button type="button" class="btn btn-sm btn-outline" data-gis-group-cancel>Cancel</button>
      </div>` : ""}
      ${drawPanelHtml}
    </div>
    <div class="gis-attribution">Map data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</div>
  `;

  // Anonymous embeds drop the household-classification filter and the
  // by-name household search (both would expose private resident info).
  const sectorFilterMarkup = anonymous ? "" : sectorFilterHtml;
  const searchMarkup = anonymous ? "" : searchHtml;

  const filterRowEl =
    container.previousElementSibling && container.previousElementSibling.classList.contains("gis-filter-row")
      ? container.previousElementSibling
      : null;
  if (filterRowEl) {
    // The row is emptied, not appended to. It holds two things and nothing
    // else: the shimmering placeholders the page seeded it with
    // (js/pages/gis.js), which are stand-ins rather than content, and the
    // controls built right here. Taking only the placeholders out left a
    // second COPY of every control on the row whenever this ran twice for the
    // same row — two Map Layers, two searches, two Report Incident buttons.
    // Clearing first makes running twice harmless; the guard in initGisMap()
    // is what stops it happening in the first place.
    filterRowEl.innerHTML = "";
    filterRowEl.insertAdjacentHTML(
      "beforeend",
      layerToggleButtonsHtml + typeFilterHtml + sectorFilterMarkup + searchMarkup,
    );
  } else {
    container
      .querySelector(".gis-map-toolbar")
      .insertAdjacentHTML(
        "afterbegin",
        `<div class="gis-toolbar-row gis-toolbar-row-wrap">${layerToggleButtonsHtml}${typeFilterHtml}${sectorFilterMarkup}</div>${searchMarkup}`,
      );
  }
  const toggleButtonsHost = filterRowEl || container;
  // Minimal embeds keep the controls in the DOM (the engine wires them) but
  // hide the filter row and legend via CSS so the map fills the width.
  if (minimal) container.classList.add("gis-minimal");

  // Legend — generated by the engine as a translucent overlay in the map's
  // bottom-left corner, one column per filter dropdown in the same order
  // (Map Layers / Building Type / Classification), so it can never drift
  // from the meta dictionaries. Any legacy sibling legend markup is removed.
  if (
    container.nextElementSibling &&
    container.nextElementSibling.classList.contains("gis-legend")
  ) {
    container.nextElementSibling.remove();
  }
  // THE KEY'S SHAPES. A legend of identical dots makes a reader match colours
  // and nothing else — and on this map the colours are the least of it: a road
  // is a thin line, a report is a pin standing on a spot, a household is a
  // filled footprint. So each entry is drawn as the thing it stands for, and
  // the eye can go looking for a shape instead of a shade.
  //
  //   line   roads, one entry per kind, at the width the map draws it
  //   pin    incident reports, the same teardrop the map drops
  //   square areas — buildings, classifications, vegetation, water
  const legendItemHtml = (dotKey, label, layer, shape) =>
    `<div class="gis-legend-item"${layer ? ` data-legend-layer="${layer}"` : ""}><div class="gis-key gis-key-${shape || "square"} gis-dot-${dotKey}"></div>${label}</div>`;
  // One road kind: a short line of its own colour and weight, so "service" and
  // "main" are told apart in the key the same way they are on the map.
  const legendRoadHtml = (kind, label) =>
    `<div class="gis-legend-item" data-legend-layer="roads"><div class="gis-key gis-key-line gis-key-road-${kind}"></div>${label}</div>`;
  // A pin, drawn from the same path the map's markers use.
  const legendPinHtml = (cls, label) =>
    `<div class="gis-legend-item" data-legend-layer="reports"><svg class="gis-key gis-key-pin ${cls}" viewBox="0 0 24 34" aria-hidden="true"><path d="${GIS_PIN_PATH}"></path></svg>${label}</div>`;
  // A classification is the colour the whole household is painted, so its
  // swatch is a footprint like the Building Type column's — taken from
  // GIS_HOUSEHOLD_SUBCAT_META, the same value renderBuildings() fills with.
  const legendClassHtml = (key, label) =>
    `<div class="gis-legend-item" data-legend-layer="buildings"><div class="gis-key gis-key-square" style="background:${GIS_HOUSEHOLD_SUBCAT_META[key].color}"></div>${label}</div>`;
  const legendColumnHtml = (title, itemsHtml) =>
    `<div class="gis-legend-col"><div class="gis-legend-col-title">${title}</div>${itemsHtml}</div>`;
  const legendHtml = `<div class="gis-legend gis-legend-overlay">
    ${legendColumnHtml(
      "Map Layers",
      [
        legendItemHtml("vegetation", "Vegetation", "vegetation", "square"),
        legendItemHtml("water", "Water", "water", "square"),
        legendRoadHtml("major", "Main Road"),
        legendRoadHtml("local", "Local Road"),
        legendRoadHtml("service", "Service Road"),
        legendPinHtml("gis-key-pin-report", "Incident Report"),
        legendPinHtml("gis-key-pin-official", "Official Report"),
      ].join(""),
    )}
    ${legendColumnHtml(
      "Building Type",
      Object.entries(GIS_BUILDING_TYPE_META)
        .map(([key, m]) => legendItemHtml(key, m.label, "buildings", "square"))
        .join(""),
    )}
    ${
      anonymous
        ? ""
        : legendColumnHtml(
            "Household Classification",
            Object.entries(GIS_HOUSEHOLD_SUBCAT_META)
              .map(([key, m]) => legendClassHtml(key, m.label))
              .join(""),
          )
    }
  </div>`;
  container.querySelector(".gis-svg-wrap").insertAdjacentHTML("beforeend", legendHtml);
  const legendEl = container.querySelector(".gis-legend-overlay");
  container
    .querySelector(".gis-svg-wrap")
    .insertAdjacentHTML("beforeend", `<div class="gis-measure-readout" hidden></div>`);
  const measureReadoutEl = container.querySelector(".gis-measure-readout");

  const svg = container.querySelector(".gis-svg");
  const defsEl = svg.querySelector("defs");
  const viewport = container.querySelector(".gis-svg-viewport");
  const vegetationLayer = container.querySelector(".gis-vegetation-layer");
  const waterLayer = container.querySelector(".gis-water-layer");
  const hazardLayer = container.querySelector(".gis-hazard-layer");
  const constructionLayer = container.querySelector(".gis-construction-layer");
  const roadsLayer = container.querySelector(".gis-roads-layer");
  const buildingsLayer = container.querySelector(".gis-buildings-layer");
  const baseLayersEl = container.querySelector(".gis-base-layers");
  const heatLayer = container.querySelector(".gis-heat-layer");
  const accidentsLayer = container.querySelector(".gis-accidents-layer");
  const reportsLayer = container.querySelector(".gis-reports-layer");
  const drawPreviewLayer = container.querySelector(".gis-draw-preview-layer");
  const popupEl = container.querySelector(".gis-popup");
  const formEl = container.querySelector(".gis-pin-form");
  const reportHintEl = container.querySelector(".gis-report-hint");
  const locateBtn = container.querySelector("[data-gis-locate]");
  if (locateBtn) locateBtn.addEventListener("click", locateAndPin);
  const drawHintEl = container.querySelector(".gis-draw-hint");
  const measureBtn = container.querySelector("[data-gis-measure]");
  const outsideBtn = container.querySelector("[data-gis-outside-toggle]");
  const editToggleBtn = container.querySelector("[data-gis-edit-toggle]");
  const deselectBtn = container.querySelector("[data-gis-deselect-tool]");
  const buildingsToggleBtn = toggleButtonsHost.querySelector("[data-gis-buildings-toggle]");
  const roadsToggleBtn = toggleButtonsHost.querySelector("[data-gis-roads-toggle]");
  const waterToggleBtn = toggleButtonsHost.querySelector("[data-gis-water-toggle]");
  const vegetationToggleBtn = toggleButtonsHost.querySelector("[data-gis-vegetation-toggle]");
  const hazardToggleBtn = toggleButtonsHost.querySelector("[data-gis-hazard-toggle]");
  const constructionToggleBtn = toggleButtonsHost.querySelector("[data-gis-construction-toggle]");
  const accidentsToggleBtn = toggleButtonsHost.querySelector("[data-gis-accidents-toggle]");
  const reportsToggleBtn = toggleButtonsHost.querySelector("[data-gis-reports-toggle]");
  const drawPanelEl = container.querySelector("[data-gis-draw-panel]");
  const typesPanelEl = container.querySelector("[data-gis-types-panel]");
  const shapePanelEl = container.querySelector("[data-gis-shape-panel]");
  const typesTitleEl = container.querySelector("[data-gis-types-title]");
  const typesListEl = container.querySelector("[data-gis-types-list]");
  const actionsPanelEl = container.querySelector("[data-gis-actions-panel]");
  const drawMainPanelEl = container.querySelector(".gis-draw-main-panel");
  const markHazardBtn = container.querySelector("[data-gis-mark-hazard]");
  let openTypesGroup = null; // which element's types panel is showing
  const drawFinishBtn = container.querySelector("[data-gis-draw-finish]");
  const drawCancelBtn = container.querySelector("[data-gis-draw-cancel]");
  const searchWrapEl = toggleButtonsHost.querySelector("[data-gis-search-wrap]");
  const searchInputEl = toggleButtonsHost.querySelector("[data-gis-search-input]");
  const searchResultsEl = toggleButtonsHost.querySelector("[data-gis-search-results]");
  // "Report Incident" (right of the search bar) opens the same unified
  // incident modal residents use; the report lands as a pin on this map.
  toggleButtonsHost
    .querySelector("[data-gis-report-incident]")
    ?.addEventListener("click", () => {
      if (typeof openIncidentModal === "function") openIncidentModal();
      else if (typeof showToast === "function") showToast("Incident reporting is unavailable here");
    });
  // Dropdown open/close, shared by all three filter dropdowns (Building
  // Type, Classification, Map Layers). One panel open at a time; clicks on
  // the Map Layers toggle rows keep that panel open so several layers can be
  // flipped in one visit; clicking anywhere else closes everything.
  const filterDropdowns = Array.from(toggleButtonsHost.querySelectorAll(".gis-elements-dropdown"));
  function closeFilterDropdowns(except) {
    filterDropdowns.forEach((dd) => {
      if (dd === except) return;
      dd.querySelector(".gis-elements-panel").hidden = true;
      dd.classList.remove("open");
    });
  }
  filterDropdowns.forEach((dd) => {
    const openBtn = dd.querySelector(".gis-elements-btn");
    const panel = dd.querySelector(".gis-elements-panel");
    openBtn.addEventListener("click", (evt) => {
      evt.stopPropagation();
      closeFilterDropdowns(dd);
      panel.hidden = !panel.hidden;
      dd.classList.toggle("open", !panel.hidden);
    });
  });
  document.addEventListener("click", (evt) => {
    filterDropdowns.forEach((dd) => {
      if (!dd.contains(evt.target)) {
        dd.querySelector(".gis-elements-panel").hidden = true;
        dd.classList.remove("open");
      }
    });
  });

  // Pin Settings. Wired after the shared dropdown open/close above, so by the
  // time this button's own listener runs the panel has already been opened
  // (or shut) by that one.
  const pinSettingsEl = toggleButtonsHost.querySelector("[data-gis-pin-settings]");
  if (pinSettingsEl) wirePinSettings(pinSettingsEl);
  // The front page's side of it: renderReports() holds the report pins back
  // until the setting has been read, then this draws them. Asynchronous, so
  // it lands after this function has finished building the map.
  if (anonymous) gisLoadPublicPins().then(() => renderReports());

  function wirePinSettings(el) {
    const panel = el.querySelector(".gis-elements-panel");
    const listEl = el.querySelector("[data-gis-pins-list]");
    const saveBtn = el.querySelector("[data-gis-pins-save]");
    const statusEl = el.querySelector("[data-gis-pins-status]");
    const badgeEl = el.querySelector("[data-gis-pins-badge]");
    const allTypes = Object.keys(GIS_REPORT_TYPE_META);
    let saved = null; // hidden kinds as stored; null until read
    let draft = [];
    let saving = false;

    const same = (a, b) => a.slice().sort().join() === b.slice().sort().join();
    const dirty = () => saved !== null && !same(draft, saved);

    function paint() {
      listEl.querySelectorAll("[data-gis-pin-type]").forEach((btn) => {
        const shown = !draft.includes(btn.getAttribute("data-gis-pin-type"));
        btn.classList.toggle("active", shown);
        btn.setAttribute("aria-pressed", shown ? "true" : "false");
        btn.title = shown ? "Shown on the front page map — click to hide" : "Hidden from the front page map — click to show";
      });
      const shown = allTypes.length - draft.length;
      saveBtn.disabled = saving || !dirty();
      if (saved === null) statusEl.textContent = "Reading the current setting…";
      else if (saving) statusEl.textContent = "Saving…";
      else if (dirty()) statusEl.textContent = `${shown} of ${allTypes.length} kinds shown — not saved yet`;
      else statusEl.textContent = `${shown} of ${allTypes.length} kinds shown on the front page`;
      // The button says, without opening it, that the public map is missing
      // something.
      const hidden = saved ? saved.length : 0;
      badgeEl.hidden = !hidden;
      badgeEl.textContent = hidden ? `${hidden} hidden` : "";
      el.classList.toggle("gis-pins-limited", !!hidden);
    }

    async function load() {
      const hidden = await gisLoadPublicPins(true);
      saved = hidden.slice();
      draft = hidden.slice();
      paint();
    }

    el.querySelector(".gis-elements-btn").addEventListener("click", () => {
      if (panel.hidden) return;
      // Open towards whichever side has room inside the filter row: the
      // button wraps to wherever the row's width puts it.
      const row = toggleButtonsHost.getBoundingClientRect();
      const btn = el.getBoundingClientRect();
      el.classList.toggle("gis-panel-align-end", btn.left + panel.offsetWidth > row.right);
      // Re-read on every opening (another official may have changed it),
      // unless there are edits here that have not been saved yet.
      if (!dirty()) load();
    });
    listEl.addEventListener("click", (evt) => {
      const btn = evt.target.closest("[data-gis-pin-type]");
      if (!btn || saved === null) return;
      const type = btn.getAttribute("data-gis-pin-type");
      draft = draft.includes(type) ? draft.filter((t) => t !== type) : draft.concat(type);
      paint();
    });
    el.querySelector("[data-gis-pins-all]").addEventListener("click", () => {
      if (saved === null) return;
      draft = [];
      paint();
    });
    el.querySelector("[data-gis-pins-none]").addEventListener("click", () => {
      if (saved === null) return;
      draft = allTypes.slice();
      paint();
    });
    saveBtn.addEventListener("click", async () => {
      if (!dirty() || typeof apiPut !== "function") return;
      saving = true;
      paint();
      try {
        const r = await apiPut("/api/gis/public-pins", { hidden: draft });
        saved = r && Array.isArray(r.hidden) ? r.hidden.slice() : draft.slice();
        draft = saved.slice();
        gisPublicPinsHidden = saved.slice();
        gisPublicPinsPromise = Promise.resolve(gisPublicPinsHidden);
        saving = false;
        paint();
        const shown = allTypes.length - saved.length;
        if (typeof showToast === "function")
          showToast(`Front page map updated — ${shown} of ${allTypes.length} kinds of pin shown`, gisIcon("toggleEye"));
      } catch (err) {
        saving = false;
        paint();
        statusEl.textContent = (err && err.message) || "Could not save the setting.";
      }
    });

    paint();
    load();
  }

  // Choice dropdowns: picking an option applies the filter to every map
  // embed on the page (and syncs all matching dropdowns), then closes.
  toggleButtonsHost.querySelectorAll("[data-gis-choice]").forEach((dd) => {
    const kind = dd.getAttribute("data-gis-choice");
    const panel = dd.querySelector(".gis-elements-panel");
    panel.querySelectorAll(".gis-choice-option").forEach((opt) => {
      opt.addEventListener("click", (evt) => {
        evt.stopPropagation();
        const value = opt.getAttribute("data-value");
        if (kind === "type") gisApplyTypeFilter(value);
        else gisApplySectorFilter(value);
        panel.hidden = true;
        dd.classList.remove("open");
      });
    });
  });

  // The viewBox-space rect the container actually shows. The square 0..1000
  // viewBox letterboxes inside non-square containers ("meet"), so the visible
  // region extends past 0/1000 along the container's longer axis.
  function visibleViewBoxRect() {
    const rect = svg.getBoundingClientRect();
    const pxPerUnit = Math.min(rect.width, rect.height) / 1000 || 1;
    const halfW = rect.width / pxPerUnit / 2;
    const halfH = rect.height / pxPerUnit / 2;
    return { minX: 500 - halfW, maxX: 500 + halfW, minY: 500 - halfH, maxY: 500 + halfH };
  }

  // Keeps the view inside the map's home extent — the area visible in the
  // initial fitted view. Zoomed in, you can pan around, but never past the
  // edges of what the map showed on load; at the fit zoom itself the view is
  // pinned. Recomputed from the live container size so a resize can't strand
  // the view somewhere it could no longer reach.
  // The fit zoom as of the last clamp. Panning is only possible above it (see
  // clampPan), and the touch handling further down needs to know which side of
  // it the view is on to decide whether a one-finger drag belongs to the map
  // or to the page. Stashed rather than recomputed because computeFitZoom()
  // reads layout, and this is wanted on every frame of a pan.
  let lastFitZoom = 1;

  function clampPan() {
    const vis = visibleViewBoxRect();
    const fitZoom = computeFitZoom();
    lastFitZoom = fitZoom;
    const fitPan = 500 * (1 - fitZoom);
    const clampAxis = (pan, visMin, visMax) => {
      const homeMin = (visMin - fitPan) / fitZoom;
      const homeMax = (visMax - fitPan) / fitZoom;
      const lo = visMax - state.zoom * homeMax;
      const hi = visMin - state.zoom * homeMin;
      if (lo > hi) return (lo + hi) / 2; // zoom below fit (transient): pin centered
      return Math.min(Math.max(pan, lo), hi);
    };
    state.panX = clampAxis(state.panX, vis.minX, vis.maxX);
    state.panY = clampAxis(state.panY, vis.minY, vis.maxY);
  }

  function applyTransform() {
    clampPan();
    viewport.setAttribute(
      "transform",
      `translate(${state.panX} ${state.panY}) scale(${state.zoom})`,
    );
    // Who gets a one-finger drag — the map or the page. At or below the fitted
    // zoom the map has nowhere to pan to (clampPan pins it), so taking the
    // gesture would strand a reader half way down the map with the page
    // refusing to scroll; above it the map takes the drag like any map does.
    // css/gis.css carries the two touch-action values.
    svg.classList.toggle("gis-svg-pannable", state.zoom > lastFitZoom * 1.02);
  }

  // With the view clamped to the initial fitted extent (clampPan above), a
  // feature lying entirely beyond that extent can never be scrolled into
  // view. Rendering it anyway just parks an invisible DOM node that slows
  // every pan/zoom frame, so the layer renderers skip such features.
  // Verdicts are cached by feature id; staff-drawn (custom) features are
  // never culled.
  const homeCullCache = new Map();
  function homeExtentLocalRect() {
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null; // not laid out yet — don't cull
    const vis = visibleViewBoxRect();
    const fitZoom = computeFitZoom();
    const fitPan = 500 * (1 - fitZoom);
    // ~5% padding so a container that grows a little after load (revealing
    // slightly more map than at first paint) doesn't expose culled edges.
    const padX = (vis.maxX - vis.minX) * 0.05;
    const padY = (vis.maxY - vis.minY) * 0.05;
    return {
      minX: (vis.minX - padX - fitPan) / fitZoom,
      maxX: (vis.maxX + padX - fitPan) / fitZoom,
      minY: (vis.minY - padY - fitPan) / fitZoom,
      maxY: (vis.maxY + padY - fitPan) / fitZoom,
    };
  }
  function featureInHomeExtent(feature) {
    if (feature.properties.custom) return true;
    const id = feature.properties.id;
    if (homeCullCache.has(id)) return homeCullCache.get(id);
    const home = homeExtentLocalRect();
    if (!home) return true;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    (function walk(coords) {
      if (typeof coords[0] === "number") {
        const [x, y] = project(coords[0], coords[1]);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      } else {
        coords.forEach(walk);
      }
    })(feature.geometry.coordinates);
    const visible = maxX >= home.minX && minX <= home.maxX && maxY >= home.minY && minY <= home.maxY;
    homeCullCache.set(id, visible);
    return visible;
  }

  // Projected (viewBox-space) bounding box of the boundary polygon — the
  // basis for the fit-to-container zoom below.
  const boundaryBBoxVb = (() => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    (function walk(coords) {
      if (typeof coords[0] === "number") {
        const [x, y] = project(coords[0], coords[1]);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      } else {
        coords.forEach(walk);
      }
    })(geojson.features[0].geometry.coordinates);
    return { width: maxX - minX, height: maxY - minY };
  })();

  // Zoom at which the boundary nearly fills the container. The square 0-1000
  // viewBox letterboxes inside non-square containers ("meet"), so the fit
  // depends on the container's live dimensions — recomputed on every reset.
  function computeFitZoom() {
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height || !boundaryBBoxVb.width || !boundaryBBoxVb.height) return 1;
    const pxPerUnit = Math.min(rect.width, rect.height) / 1000;
    return Math.max(
      1,
      GIS_FIT_MARGIN *
        Math.min(
          rect.width / (boundaryBBoxVb.width * pxPerUnit),
          rect.height / (boundaryBBoxVb.height * pxPerUnit),
        ),
    );
  }

  let minZoom = 1;

  function resetView() {
    const fitZoom = computeFitZoom();
    minZoom = fitZoom * GIS_MIN_ZOOM_FACTOR;
    state.zoom = fitZoom;
    // The projector centers the boundary at viewBox (500,500), which "meet"
    // keeps at the container's center — scale around that point.
    state.panX = 500 * (1 - fitZoom);
    state.panY = 500 * (1 - fitZoom);
    applyTransform();
    renderScreenScaledMarkers();
  }

  // Markers sized in screen pixels (accidents, community reports, the draw
  // preview's dots and labels) must be re-rendered whenever the zoom changes so
  // they keep a constant size.
  function renderScreenScaledMarkers() {
    renderDrawPreview();
    renderAccidents();
    renderReports();
  }

  function hidePopup() {
    popupEl.hidden = true;
    // Strip the hoverable/expanded classes so later read-only popups don't
    // inherit pointer-events:auto and start swallowing map interactions.
    popupEl.classList.remove("gis-popup-readonly", "gis-popup-hoverable", "gis-popup-expanded");
    cancelHidePopup();
  }

  // ── Hover-persistent popups (community report pins) ──
  // Read-only hover popups are pointer-events:none, so they can't hold a
  // button. Report cards instead stay put and survive the cursor's travel
  // from pin to popup via a short grace timer that either side can cancel.
  let popupHideTimer = null;
  function cancelHidePopup() {
    if (popupHideTimer) {
      clearTimeout(popupHideTimer);
      popupHideTimer = null;
    }
  }
  function scheduleHidePopup() {
    cancelHidePopup();
    popupHideTimer = setTimeout(hidePopup, 180);
  }

  function hideForm() {
    formEl.hidden = true;
  }

  // Places a popup or pin form at a point on the map (container pixels) and
  // keeps ALL of it inside the map. It opens just below the point; near the
  // right edge it slides left, and near the bottom it opens upward from the
  // point instead — a form dropped low on the map (a hazard ping's confirming
  // click, often) used to hang off the bottom edge with its Save button out of
  // reach. Measured from the element itself, so a wide card or a tall form
  // fits as well as a small hover label.
  function positionFloatingEl(el, x, y, host) {
    const rect = host.getBoundingClientRect();
    const pad = 8;
    const w = el.offsetWidth || 220;
    const h = el.offsetHeight || 0;
    let top = y - 10;
    if (top + h > rect.height - pad) top = y - h - 10; // no room below: open upward
    el.style.left = Math.max(pad, Math.min(x, rect.width - w - pad)) + "px";
    el.style.top = Math.max(pad, Math.min(top, rect.height - h - pad)) + "px";
  }

  // Read-only popup shown on hover while NOT in edit mode — info only, no
  // edit/delete actions (those are only ever reachable through the click
  // path below, which is itself gated to edit mode).
  function showInfoPopup(html, screenX, screenY) {
    popupEl.innerHTML = html;
    popupEl.classList.remove("gis-popup-hoverable", "gis-popup-expanded");
    popupEl.classList.add("gis-popup-readonly");
    popupEl.hidden = false;
    positionFloatingEl(popupEl, screenX, screenY, container);
  }

  // Editable popup (with action buttons) shown on click while in edit mode.
  function showEditPopup(screenX, screenY) {
    popupEl.classList.remove("gis-popup-readonly", "gis-popup-hoverable", "gis-popup-expanded");
    popupEl.hidden = false;
    positionFloatingEl(popupEl, screenX, screenY, container);
  }

  // Interactive hover card: clickable (pointer-events:auto via the hoverable
  // class) and fixed in place — unlike the read-only popup it must not follow
  // the cursor, or the cursor could never reach its "See more" button.
  function showHoverCard(html, screenX, screenY) {
    popupEl.innerHTML = html;
    popupEl.classList.remove("gis-popup-readonly", "gis-popup-expanded");
    popupEl.classList.add("gis-popup-hoverable");
    popupEl.hidden = false;
    positionFloatingEl(popupEl, screenX, screenY, container);
  }


  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = String(str ?? "");
    return div.innerHTML;
  }

  // Styled in-map replacement for the browser's confirm() dialog, anchored
  // where the delete was requested. onConfirm only runs on explicit
  // confirmation; Cancel (or clicking the map) dismisses it.
  function showDeleteConfirm({ title, message, confirmLabel = "Delete", onConfirm }, screenX, screenY) {
    hidePopup();
    formEl.innerHTML = `
      <div class="gis-confirm-head">
        <div class="gis-confirm-icon">${gisIcon("trash")}</div>
        <div class="gis-pin-form-title">${escapeHtml(title)}</div>
      </div>
      <div class="gis-confirm-message">${escapeHtml(message)}</div>
      <div class="gis-pin-form-actions">
        <button type="button" class="btn btn-sm btn-outline" data-gis-cancel>Cancel</button>
        <button type="button" class="btn btn-sm gis-confirm-delete" data-gis-confirm>${escapeHtml(confirmLabel)}</button>
      </div>
    `;
    formEl.hidden = false;
    positionFloatingEl(formEl, screenX, screenY, container);
    formEl.querySelector("[data-gis-cancel]").addEventListener("click", (e) => {
      e.stopPropagation();
      hideForm();
    });
    formEl.querySelector("[data-gis-confirm]").addEventListener("click", (e) => {
      e.stopPropagation();
      hideForm();
      onConfirm();
    });
    formEl.addEventListener("click", (e) => e.stopPropagation());
  }

  // Native <option> elements can't render inline SVG, so this stays text-only —
  // the matching gisIcon() is shown instead wherever the same choice appears
  // as a button, popup title, or chip (see swatchPickerHtml for those spots).
  function optionsHtml(meta, selected) {
    return Object.entries(meta)
      .map(
        ([key, m]) =>
          `<option value="${key}" ${key === selected ? "selected" : ""}>${m.label}</option>`,
      )
      .join("");
  }

  // A row of chip buttons, each showing a small colored circle + label —
  // used where a plain <option> text list wouldn't show the color at a glance.
  function swatchPickerHtml(meta, selected, pickerName) {
    const entries = Object.entries(meta);
    const selectedKey = selected && meta[selected] ? selected : entries[0][0];
    return `<div class="gis-swatch-picker" data-picker="${pickerName}">${entries
      .map(
        ([key, m]) => `
      <button type="button" class="gis-swatch-option${key === selectedKey ? " active" : ""}" data-value="${key}">
        <span class="gis-swatch-dot" style="background:${m.color}"></span>${escapeHtml(m.label)}
      </button>`,
      )
      .join("")}</div>`;
  }

  function wireSwatchPicker(pickerName) {
    const options = formEl.querySelectorAll(`[data-picker="${pickerName}"] .gis-swatch-option`);
    options.forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        options.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
      });
    });
  }

  function getSwatchValue(pickerName, fallback) {
    return (
      formEl.querySelector(`[data-picker="${pickerName}"] .gis-swatch-option.active`)?.getAttribute("data-value") ||
      fallback
    );
  }

  // Shared interaction wiring for every feature type (buildings, roads,
  // vegetation, construction, hazards, accidents). Outside edit mode, a
  // feature is read-only: hovering it shows an info popup that follows the
  // cursor, and clicks do nothing. Inside edit mode, hover info is disabled
  // and a click opens the full popup with edit/delete actions — editing and
  // deleting are only ever reachable through that click path, so both are
  // impossible while edit mode is off.
  // An open expanded report card should survive the cursor brushing over
  // other features on its way to the card — don't let their hover popups
  // clobber it (it closes via its ✕, Esc, or a background click).
  function expandedCardOpen() {
    return !popupEl.hidden && popupEl.classList.contains("gis-popup-expanded");
  }

  function attachFeatureInteraction(el, { hoverHtml, onOpen, onView, onMovePick }) {
    el.classList.add("gis-interactive-feature");
    el.addEventListener("mouseenter", (evt) => {
      if (state.drawTool || state.editMode || state.reportMode || state.pickMode || expandedCardOpen()) return;
      const svgRect = svg.getBoundingClientRect();
      showInfoPopup(hoverHtml(), evt.clientX - svgRect.left, evt.clientY - svgRect.top);
    });
    el.addEventListener("mousemove", (evt) => {
      if (state.drawTool || state.editMode || state.reportMode || state.pickMode) return;
      if (popupEl.hidden || !popupEl.classList.contains("gis-popup-readonly")) return;
      const svgRect = svg.getBoundingClientRect();
      positionFloatingEl(popupEl, evt.clientX - svgRect.left, evt.clientY - svgRect.top, container);
    });
    el.addEventListener("mouseleave", () => {
      if (state.drawTool || state.editMode || state.reportMode || state.pickMode || expandedCardOpen()) return;
      hidePopup();
    });
    el.addEventListener("click", (evt) => {
      // The one draw tool that wants the feature it was clicked on rather than
      // a point on the map: "move a building" starts by picking one up.
      if (state.drawTool === "building-move" && onMovePick && !state.moveBuildingId) {
        evt.stopPropagation();
        onMovePick();
        return;
      }
      // While placing a community report or picking an incident location, let
      // the click fall through to the map's own handler (features cover most
      // of the map surface).
      if (state.drawTool || state.reportMode || state.pickMode) return;
      evt.stopPropagation();
      // Outside edit mode a feature's click is normally nothing — the hover
      // popup has already said everything a reader can do with it. A household
      // is the exception: who lives there is the thing staff open the map to
      // find out, and it cannot be put in a popup that follows the cursor.
      if (!state.editMode) {
        if (onView) onView(evt);
        return;
      }
      onOpen(evt);
    });
  }

  // Grace-timer handoff: entering the interactive popup cancels the pending
  // hide that the pin's mouseleave scheduled; leaving it re-schedules (the
  // expanded card stays until explicitly closed).
  popupEl.addEventListener("mouseenter", () => {
    if (popupEl.classList.contains("gis-popup-hoverable")) cancelHidePopup();
  });
  popupEl.addEventListener("mouseleave", () => {
    if (popupEl.classList.contains("gis-popup-hoverable") && !popupEl.classList.contains("gis-popup-expanded")) {
      scheduleHidePopup();
    }
  });

  // ───────── Buildings (OSM + custom), taggable with resident/category info ─────────
  // Both sides compared as strings. An OSM way's feature id is a JSON NUMBER
  // (396816988) while the tombstone list comes back from the server as strings,
  // so a raw Set.has() missed every numeric id and a deleted building reappeared
  // on the next refresh. It never showed, because deleting a building also
  // deleted its row — which is not something the tombstone should have to rely
  // on, and is exactly what made removing a TAG erase the footprint.
  function allBuildingFeatures() {
    const deleted = new Set(gisLoadDeletedBuildings().map(String));
    // A base-layer building staff have moved is drawn at its corrected outline
    // rather than the one the geojson ships — see gisSetBuildingGeom(). The
    // override replaces the geometry only; the feature keeps its id, so its
    // tag, its household and every filter still find it.
    const moved = gisLoadBuildingGeoms();
    return (buildingsGeojson?.features || [])
      .filter((f) => !deleted.has(String(f.properties.id)))
      .map((f) => {
        const ring = moved[String(f.properties.id)];
        return ring
          ? { ...f, geometry: { type: "Polygon", coordinates: [ring] } }
          : f;
      })
      .concat(gisCustomBuildingFeatures());
  }

  // The residents modal lives outside the engine (js/household-panel.js,
  // loaded by the MIS pages only). The public landing map and the incident
  // modal's pick-a-spot map never load it, so the button is simply absent
  // there — which is the behaviour those maps want anyway.
  function householdPanelReady() {
    return !anonymous && typeof openHouseholdPanel === "function";
  }

  // `interactive` is true for the card a CLICK opens, which can be reached by
  // the cursor, and false for the popup that follows the mouse on hover — a
  // button in that one can never be pressed, so it gets a line of text telling
  // the reader what a click would do instead.
  function buildingInfoHtml(buildingId, interactive) {
    const tags = gisLoadBuildingTags();
    const tag = tags[buildingId];
    // The classifications shown are the derived ones, so the popup agrees with
    // the colour of the building underneath it — and names ALL of them, since
    // the fill can only show the first.
    const popupClasses = tag?.type === "households" ? gisHouseholdClassesOf(buildingId) : [];
    const displayMeta = gisTagDisplayMeta(
      tag?.type === "households" ? { ...tag, subcat: popupClasses[0] || "" } : tag,
    );
    if (displayMeta && popupClasses.length > 1) {
      displayMeta.label =
        GIS_BUILDING_TYPE_META.households.label +
        " · " +
        popupClasses.map((k) => GIS_HOUSEHOLD_SUBCAT_META[k]?.label || k).join(" + ");
    }
    const groupSize = tag?.groupId ? Object.values(tags).filter((t) => t?.groupId === tag.groupId).length : 0;
    // Anonymous embeds keep tagged *households* private — only the generic
    // "Household" tag shows, never the resident name, vulnerable
    // classification, or free-text notes. Businesses and government buildings
    // are public info, so they still show their full details.
    if (anonymous && tag?.type === "households") {
      const typeMeta = GIS_BUILDING_TYPE_META.households;
      return `<div class="gis-popup-title">${gisIcon(typeMeta.icon)} ${escapeHtml(typeMeta.label)}</div>`;
    }
    // A household tag IS the household record, so the popup can say how many
    // residents have attached themselves to it — the whole point of tagging
    // one. Staff-only (the anonymous branch above has already returned).
    const members = tag?.type === "households" ? gisHouseholdMembers[buildingId] : undefined;
    const memberLine =
      members === undefined
        ? ""
        : `<div class="gis-popup-cat">${gisIcon("family")} ${
            members === 0
              ? "No residents connected yet"
              : `${members} resident${members === 1 ? "" : "s"} connected`
          }</div>`;
    // Households: the roster is one click away, and the reader is told so.
    const isHousehold = tag?.type === "households" && householdPanelReady();
    const residentsAction = !isHousehold
      ? ""
      : interactive
        ? `<button type="button" class="gis-popup-action gis-popup-residents" data-gis-household="${escapeHtml(String(buildingId))}">${gisIcon("family")} ${
            members ? `View ${members} resident${members === 1 ? "" : "s"}` : "Connect a resident"
          }</button>`
        : `<div class="gis-popup-hint">${gisIcon("family")} Click the house to see who lives here</div>`;
    return tag
      ? `
      <div class="gis-popup-title">${gisIcon(displayMeta ? displayMeta.icon : "home")} ${escapeHtml(tag.name)}</div>
      ${displayMeta ? `<div class="gis-popup-cat">${escapeHtml(displayMeta.label)}</div>` : ""}
      ${memberLine}
      ${groupSize > 1 ? `<div class="gis-popup-cat">${gisIcon("layers")} Group of ${groupSize} buildings</div>` : ""}
      ${tag.notes ? `<div class="gis-popup-notes">${escapeHtml(tag.notes)}</div>` : ""}
      ${residentsAction}
    `
      : `
      <div class="gis-popup-title">${gisIcon("home")} Untagged Building</div>
      <div class="gis-popup-cat">No resident info yet</div>
    `;
  }

  // Opens the residents modal for a household, from whichever card the button
  // was pressed on. The map key is what the API takes (routes/households.js),
  // and it is the same key the tag is stored under here.
  function wireHouseholdButton() {
    const btn = popupEl.querySelector("[data-gis-household]");
    if (!btn) return;
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-gis-household");
      hidePopup();
      openHouseholdPanel(key);
    });
  }

  // Rendered inside-boundary building paths by id — lets group-hover reach
  // sibling paths without a DOM query per hover.
  let buildingPathsById = new Map();

  // Hovering any member of a tag group highlights the other members, so the
  // group's full footprint is visible at a glance. Works in view and edit
  // mode alike.
  function highlightGroupPeers(buildingId, on) {
    const tags = gisLoadBuildingTags();
    const groupId = tags[buildingId]?.groupId;
    if (!groupId) return;
    Object.keys(tags).forEach((id) => {
      if (id !== String(buildingId) && tags[id]?.groupId === groupId) {
        const peer = buildingPathsById.get(id);
        if (peer) peer.classList.toggle("gis-building-group-hover", on);
      }
    });
  }

  function renderBuildings() {
    buildingsLayer.innerHTML = "";
    buildingPathsById = new Map();
    if (!state.showBuildings) return;

    const tags = gisLoadBuildingTags();
    const filtering = state.typeFilter !== "all" || state.sectorFilter !== "all";
    allBuildingFeatures().forEach((feature) => {
      if (!featureInHomeExtent(feature)) return;
      const buildingId = feature.properties.id;
      // Held by the move tool: the draw preview is showing it, so drawing it
      // here as well would put the same building on the map twice.
      if (state.moveBuildingId !== null && String(buildingId) === String(state.moveBuildingId)) return;
      const tag = tags[buildingId];

      // Surrounding-context buildings (outside the boundary): faded, not
      // taggable/hoverable, and hidden entirely while filtering or while the
      // top-left outside-the-border toggle has them switched off.
      if (!featureInsideBoundary(feature)) {
        if (filtering || !state.showOutside) return;
        const ctx = document.createElementNS("http://www.w3.org/2000/svg", "path");
        ctx.setAttribute("d", gisGeometryToPath(feature.geometry, project));
        ctx.setAttribute("class", "gis-building gis-building-outside");
        buildingsLayer.appendChild(ctx);
        return;
      }

      // A household's classifications come from the residents connected to it,
      // not from the tag — see gisLoadHouseholdMembers().
      const householdClasses = tag?.type === "households" ? gisHouseholdClassesOf(buildingId) : [];

      // The two dropdown filters combine: building type narrows by tag.type;
      // household classification narrows to households that HOLD that
      // classification — a senior/solo-parent household answers to both
      // filters, because it is genuinely both.
      if (state.typeFilter !== "all" && tag?.type !== state.typeFilter) return;
      if (state.sectorFilter !== "all" && !householdClasses.includes(state.sectorFilter)) return;

      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", gisGeometryToPath(feature.geometry, project));
      let cls = "gis-building";
      if (tag) cls += " gis-building-tagged";
      if (tag?.type) cls += " gis-building-cat-" + tag.type;

      // A household someone vulnerable lives in is painted, whole, in that
      // classification's colour — a senior citizen's house reads amber from
      // across the map, with nothing to hunt for in a corner. A household that
      // is several things takes the first in priority order
      // (GIS_HOUSEHOLD_SUBCAT_META) and its popup names the rest. The colour
      // rides in as a custom property so the meta dictionary stays the one
      // place it is written down.
      //
      // Not on anonymous embeds: which vulnerable groups live in a house is
      // exactly the fact a public map must not disclose, so there every
      // household is the one household blue. Nor on a building being picked
      // for group tagging, where the blue selection wash has to win.
      const groupPicked = state.groupSelection.has(String(buildingId));
      const classMeta =
        !anonymous && !groupPicked && householdClasses.length
          ? GIS_HOUSEHOLD_SUBCAT_META[householdClasses[0]]
          : null;
      if (classMeta) {
        cls += " gis-building-classified";
        path.style.setProperty("--class-color", classMeta.color);
      }
      if (groupPicked) cls += " gis-building-grouped";
      path.setAttribute("class", cls);
      buildingPathsById.set(String(buildingId), path);
      path.addEventListener("mouseenter", () => highlightGroupPeers(buildingId, true));
      path.addEventListener("mouseleave", () => highlightGroupPeers(buildingId, false));
      attachFeatureInteraction(path, {
        hoverHtml: () => buildingInfoHtml(buildingId),
        // View mode: a tagged household opens its roster, anything else keeps
        // doing nothing (the hover popup has already said what it is).
        onView: () => {
          if (!(tag?.type === "households" && householdPanelReady())) return;
          hidePopup();
          openHouseholdPanel(String(buildingId));
        },
        onOpen: (evt) => {
          // Group-select mode: clicks pick/unpick buildings for a shared tag
          // instead of opening the single-building popup.
          if (state.groupSelect) {
            const key = String(buildingId);
            if (state.groupSelection.has(key)) state.groupSelection.delete(key);
            else state.groupSelection.add(key);
            path.classList.toggle("gis-building-grouped", state.groupSelection.has(key));
            updateGroupDock();
            return;
          }
          const svgRect = svg.getBoundingClientRect();
          showBuildingPopup(buildingId, feature.properties.custom, evt.clientX - svgRect.left, evt.clientY - svgRect.top);
        },
        onMovePick: () => pickBuildingToMove(buildingId, feature),
      });
      buildingsLayer.appendChild(path);
    });
  }

  // ── Move / rotate an existing building ──────────────────────────────────────
  // Picking one up hands its outline to the ordinary draw preview, so every
  // gesture the drawing tools already have applies to it unchanged: drag inside
  // to move, drag a vertex to reshape, and the rotate handle to spin it. The
  // building itself is hidden while it is held (see renderBuildings' skip),
  // otherwise it would appear to be in two places at once.
  function pickBuildingToMove(buildingId, feature) {
    const ring = feature.geometry?.coordinates?.[0];
    if (!Array.isArray(ring) || ring.length < 4) {
      if (typeof showToast === "function")
        showToast("That building has no outline to move", gisIcon("alertCircle"));
      return;
    }
    state.moveBuildingId = buildingId;
    state.moveBuildingIsCustom = !!feature.properties.custom;
    // Drop the repeated closing vertex — drawPoints holds an open ring, and the
    // finish step closes it again.
    const open = ring.slice(0, -1).map((p) => p.slice());
    state.drawPoints = open;
    hidePopup();
    renderBuildings();
    renderDrawPreview();
    updateDrawUI();
  }

  // Puts the building back exactly as it was and returns the tool to "pick one".
  function releaseMovedBuilding() {
    state.moveBuildingId = null;
    state.moveBuildingIsCustom = false;
    state.drawPoints = [];
    renderBuildings();
    renderDrawPreview();
    updateDrawUI();
  }

  function showBuildingPopup(buildingId, isCustom, screenX, screenY) {
    const tag = gisLoadBuildingTags()[buildingId];
    popupEl.innerHTML =
      buildingInfoHtml(buildingId, true) +
      `
      <button type="button" class="gis-popup-action" data-gis-edit-building>${tag ? (tag.groupId ? "Edit group tag" : "Edit tag") : "+ Tag this building"}</button>
      <button type="button" class="gis-popup-action" data-gis-group-toggle>${gisIcon("layers")} ${tag?.groupId ? "Add buildings to group" : "Group tagging"}</button>
      ${tag ? `<button type="button" class="gis-popup-delete" data-gis-untag-building>Remove tag</button>` : ""}
      <button type="button" class="gis-popup-delete" data-gis-delete-building>Delete building</button>
    `;
    showEditPopup(screenX, screenY);
    wireHouseholdButton();

    popupEl.querySelector("[data-gis-edit-building]").addEventListener("click", () => {
      showBuildingTagForm(buildingId, tag, screenX, screenY);
    });
    popupEl.querySelector("[data-gis-group-toggle]").addEventListener("click", () => {
      enterGroupSelect(buildingId, tag);
    });
    popupEl.querySelector("[data-gis-untag-building]")?.addEventListener("click", () => {
      // Untag, NOT delete — "Remove tag" takes the label off a building that
      // is staying on the map. gisClearBuildingTag() is the other thing: the
      // tag half of deleting the building, whose DELETE drops the row the
      // footprint's geometry lives in.
      gisUntagBuilding(buildingId);
      if (typeof logAudit === "function")
        logAudit("MAP_TAG_REMOVE", `Tag "${tag?.name || "Untagged"}" removed from building ${buildingId}`, "info", "map");
      hidePopup();
      renderBuildings();
    });
    popupEl.querySelector("[data-gis-delete-building]").addEventListener("click", () => {
      showDeleteConfirm(
        {
          title: "Delete this building?",
          message: "It will be moved to the Archive, where it can be restored anytime.",
          confirmLabel: "Move to Archive",
          onConfirm: () => {
            const customBackup = isCustom ? gisLoadJSON(GIS_CUSTOM_BUILDINGS_KEY, []).find((b) => b.id === buildingId) : null;
            gisArchiveBuilding({
              id: buildingId,
              isCustom,
              coordinates: customBackup ? customBackup.coordinates : null,
              tag: tag || null,
            });
            if (isCustom) gisDeleteCustomBuilding(buildingId);
            else gisSoftDeleteBuilding(buildingId);
            renderBuildings();
            if (typeof showToast === "function") showToast("Building moved to Archive", gisIcon("trash"));
          },
        },
        screenX,
        screenY,
      );
    });
  }

  // ── Group tagging — entered from a building popup's "Group tagging"
  // button. While active, clicks on buildings toggle selection (see
  // renderBuildings) instead of opening popups, and a floating dock shows
  // the running count with Tag Group / Cancel actions. Saving applies one
  // shared tag to every selected building.
  const groupDockEl = container.querySelector("[data-gis-group-dock]");
  const groupCountEl = groupDockEl ? groupDockEl.querySelector("[data-gis-group-count]") : null;
  function enterGroupSelect(seedId, existingTag) {
    state.groupSelect = true;
    // Re-opening an existing group pre-selects every current member, so new
    // buildings can be added (or members unpicked) without re-selecting the
    // whole group from scratch. Saving keeps the same groupId.
    if (existingTag?.groupId) {
      const tags = gisLoadBuildingTags();
      state.groupEditId = existingTag.groupId;
      state.groupSeedTag = existingTag;
      state.groupSelection = new Set(
        Object.keys(tags).filter((id) => tags[id]?.groupId === existingTag.groupId),
      );
    } else {
      state.groupEditId = null;
      state.groupSeedTag = null;
      state.groupSelection = new Set([String(seedId)]);
    }
    hidePopup();
    hideForm();
    renderBuildings();
    updateGroupDock();
  }
  function exitGroupSelect() {
    if (!state.groupSelect) return;
    state.groupSelect = false;
    state.groupSelection = new Set();
    state.groupEditId = null;
    state.groupSeedTag = null;
    if (groupDockEl) groupDockEl.hidden = true;
    hideForm();
    renderBuildings();
  }
  function updateGroupDock() {
    if (!groupDockEl) return;
    groupDockEl.hidden = !state.groupSelect;
    const n = state.groupSelection.size;
    groupCountEl.textContent = `${n} building${n === 1 ? "" : "s"} selected`;
    groupDockEl.querySelector("[data-gis-group-tag]").disabled = n === 0;
  }
  if (groupDockEl) {
    groupDockEl.querySelector("[data-gis-group-cancel]").addEventListener("click", exitGroupSelect);
    groupDockEl.querySelector("[data-gis-group-tag]").addEventListener("click", () => {
      const rect = container.getBoundingClientRect();
      showBuildingTagForm(null, state.groupSeedTag, rect.width / 2 - 110, rect.height / 3, undefined, [...state.groupSelection]);
    });
  }

  // presetType is passed when the building was just drawn via the draw panel
  // (where the type was already picked) — the form then shows the type as a
  // fixed line instead of a selector. Tagging/editing existing buildings
  // still gets the full selector. groupIds (from group tagging) switches the
  // form to apply the same tag to every id in the list.
  function showBuildingTagForm(buildingId, existingTag, screenX, screenY, presetType, groupIds) {
    hidePopup();
    const normalized = gisNormalizeBuildingTag(existingTag);
    const typeOptions =
      `<option value="">— Select type —</option>` + optionsHtml(GIS_BUILDING_TYPE_META, normalized?.type);
    const presetMeta = presetType ? GIS_BUILDING_TYPE_META[presetType] : null;
    const typeRowHtml = presetMeta
      ? `<div class="gis-pin-form-static">${gisIcon(presetMeta.icon)} ${escapeHtml(presetMeta.label)}</div>`
      : `<label class="gis-pin-form-label">Building Type
          <select class="gis-pin-form-input" data-f="type">${typeOptions}</select>
        </label>`;
    formEl.innerHTML = `
      <div class="gis-pin-form-title">${groupIds ? `Tag ${groupIds.length} Buildings` : "Tag Building"}</div>
      ${typeRowHtml}
      <label class="gis-pin-form-label">Name
        <input type="text" class="gis-pin-form-input" data-f="name" placeholder="${groupIds ? "e.g. Riverside Compound" : "e.g. Dela Cruz Residence"}" value="${normalized ? escapeHtml(normalized.name) : ""}" />
      </label>
      <label class="gis-pin-form-label">Notes
        <textarea class="gis-pin-form-input" data-f="notes" placeholder="Optional notes">${normalized ? escapeHtml(normalized.notes || "") : ""}</textarea>
      </label>
      <div class="gis-pin-form-error" data-gis-form-error hidden></div>
      <div class="gis-pin-form-actions">
        <button type="button" class="btn btn-sm btn-outline" data-gis-cancel>Cancel</button>
        <button type="button" class="btn btn-sm btn-gold" data-gis-save>Save Tag</button>
      </div>
    `;
    formEl.hidden = false;
    positionFloatingEl(formEl, screenX, screenY, container);

    // There is no Household Classification field here any more. A household is
    // senior / pwd / solo-parent / indigent because of who lives in it, so it
    // is read off the residents connected to it (routes/households.js) instead
    // of being picked twice — once on the resident, once on the building — and
    // drifting apart the moment either changes.
    const typeSelect = formEl.querySelector('[data-f="type"]');
    typeSelect?.addEventListener("change", clearFormError);

    // Validation messages live under the fields rather than in a toast: the
    // form stays open on a rejected save, so the reason has to stay with it.
    const errorEl = formEl.querySelector("[data-gis-form-error]");
    function showFormError(msg) {
      errorEl.textContent = msg;
      errorEl.hidden = false;
    }
    function clearFormError() {
      errorEl.hidden = true;
    }
    formEl.querySelector('[data-f="name"]').addEventListener("input", clearFormError);

    formEl.querySelector("[data-gis-cancel]").addEventListener("click", (e) => {
      e.stopPropagation();
      hideForm();
    });
    formEl.querySelector("[data-gis-save]").addEventListener("click", (e) => {
      e.stopPropagation();
      const name = formEl.querySelector('[data-f="name"]').value.trim();
      const type = presetType || typeSelect.value;
      // Sent empty, which clears any classification an older tag still carries:
      // the residents are the record now, and a leftover hand-picked value
      // would be a second answer to the same question.
      const subcat = "";
      const notes = formEl.querySelector('[data-f="notes"]').value.trim();
      if (!name) {
        formEl.querySelector('[data-f="name"]').focus();
        return;
      }
      if (!type) {
        typeSelect.focus();
        return;
      }
      // Two households cannot share a name — see gisFindHouseholdNameConflict.
      // The ids being written now are excluded, so re-saving a household under
      // its own name (or a group under the name it already has) is not a
      // conflict; only a DIFFERENT household holding the name is.
      if (type === "households") {
        let savingIds = groupIds || [buildingId];
        if (!groupIds && normalized?.groupId) {
          const all = gisLoadBuildingTags();
          savingIds = Object.keys(all).filter((id) => all[id]?.groupId === normalized.groupId);
        }
        const clash = gisFindHouseholdNameConflict(
          name,
          savingIds,
          groupIds ? state.groupEditId : normalized?.groupId,
        );
        if (clash) {
          showFormError(`A household named "${clash.tag.name}" already exists. Household names must be unique.`);
          formEl.querySelector('[data-f="name"]').focus();
          return;
        }
      }
      clearFormError();
      const tagValue = { name, type, subcat, notes };
      const typeIcon = gisIcon(GIS_BUILDING_TYPE_META[type]?.icon || "home");
      if (groupIds) {
        // Members share a groupId so hovering one highlights the rest and
        // editing one updates them all. Re-saving an existing group keeps its
        // id; members unpicked during re-selection leave the group.
        const groupId = state.groupEditId || gisNewId("grp");
        if (state.groupEditId) {
          const all = gisLoadBuildingTags();
          Object.keys(all).forEach((id) => {
            if (all[id]?.groupId === groupId && !groupIds.includes(id)) {
              const { groupId: _removed, ...rest } = all[id];
              // A footprint dropped from a HOUSEHOLD group is untagged rather
              // than left holding a copy of the tag: the household IS the
              // group, so a footprint that leaves is no longer part of it, and
              // keeping the name would mint the exact duplicate the check above
              // forbids. The building itself stays on the map, just untagged.
              // Other building types have no uniqueness rule, so they keep
              // their tag and merely leave the group.
              if (rest.type === "households") gisUntagBuilding(id);
              else gisSaveBuildingTag(id, rest);
            }
          });
        }
        groupIds.forEach((id) => gisSaveBuildingTag(id, { ...tagValue, groupId }, groupIds));
        exitGroupSelect(); // also hides the form and re-renders
        if (typeof logAudit === "function")
          logAudit(
            "MAP_TAG_SAVE",
            `Group tag "${name}" (${GIS_BUILDING_TYPE_META[type]?.label || type}) applied to ${groupIds.length} building${groupIds.length === 1 ? "" : "s"}`,
            "info",
            "map",
          );
        if (typeof showToast === "function")
          showToast(`${groupIds.length} building${groupIds.length === 1 ? "" : "s"} tagged`, typeIcon);
        return;
      }
      if (normalized?.groupId) {
        // Editing a group member: the change applies to the whole group.
        const all = gisLoadBuildingTags();
        const memberIds = Object.keys(all).filter((id) => all[id]?.groupId === normalized.groupId);
        memberIds.forEach((id) => gisSaveBuildingTag(id, { ...tagValue, groupId: normalized.groupId }, memberIds));
        hideForm();
        renderBuildings();
        if (typeof logAudit === "function")
          logAudit(
            "MAP_TAG_SAVE",
            `Group tag "${name}" updated (${memberIds.length} building${memberIds.length === 1 ? "" : "s"})`,
            "info",
            "map",
          );
        if (typeof showToast === "function") showToast(`Group updated (${memberIds.length} buildings)`, typeIcon);
        return;
      }
      gisSaveBuildingTag(buildingId, tagValue);
      hideForm();
      renderBuildings();
      if (typeof logAudit === "function")
        logAudit(
          "MAP_TAG_SAVE",
          `Building ${buildingId} tagged "${name}" (${GIS_BUILDING_TYPE_META[type]?.label || type})`,
          "info",
          "map",
        );
      if (typeof showToast === "function") showToast("Building tagged", typeIcon);
    });
    formEl.addEventListener("click", (e) => e.stopPropagation());
  }

  // ───────── Roads (OSM context + custom, custom ones are taggable/deletable) ─────────
  function roadInfoHtml(props) {
    const roadTypeLabel = GIS_ROAD_TYPE_META[props.roadType]?.label || props.roadType || "Road";
    return `
      <div class="gis-popup-title">${gisIcon("road")} ${escapeHtml(props.name || "Unnamed Road")}</div>
      <div class="gis-popup-cat">${escapeHtml(roadTypeLabel)}</div>
    `;
  }

  // Roads are drawn in two passes, the way a street map draws them: every road
  // is laid down once as a wider "casing" line, then all of them again in white
  // on top. Both passes have to finish before the other starts — a casing drawn
  // directly under its own road would still be painted over the white of the
  // road BEFORE it, and every junction would show a seam. The casing group is
  // inert; clicks belong to the road itself, in the pass above it.
  function renderRoads() {
    roadsLayer.innerHTML = "";
    if (!state.showRoads) return;

    const casingLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
    casingLayer.setAttribute("class", "gis-road-casing-layer");
    const roadLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
    roadsLayer.appendChild(casingLayer);
    roadsLayer.appendChild(roadLayer);

    const addCasing = (d, kind) => {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      path.setAttribute("class", "gis-road-casing gis-road-casing-" + kind);
      casingLayer.appendChild(path);
    };

    (roadsGeojson?.features || []).forEach((feature) => {
      if (!featureInHomeExtent(feature)) return;
      const d = gisGeometryToPath(feature.geometry, project);
      const kind = gisRoadTypeForHighway(feature.properties.highway);
      addCasing(d, kind);
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      path.setAttribute("class", "gis-road gis-road-" + kind);
      roadLayer.appendChild(path);
    });

    gisCustomRoadFeatures().forEach((feature) => {
      const d = gisGeometryToPath(feature.geometry, project);
      const kind = feature.properties.roadType || "local";
      addCasing(d, kind);
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      path.setAttribute("class", "gis-road gis-road-" + kind);
      attachFeatureInteraction(path, {
        hoverHtml: () => roadInfoHtml(feature.properties),
        onOpen: (evt) => {
          const svgRect = svg.getBoundingClientRect();
          showRoadPopup(feature.properties, evt.clientX - svgRect.left, evt.clientY - svgRect.top);
        },
      });
      roadLayer.appendChild(path);
    });
  }

  function showRoadPopup(props, screenX, screenY) {
    popupEl.innerHTML =
      roadInfoHtml(props) +
      `
      <button type="button" class="gis-popup-action" data-gis-edit>Edit</button>
      <button type="button" class="gis-popup-delete" data-gis-delete>Delete road</button>
    `;
    showEditPopup(screenX, screenY);
    popupEl.querySelector("[data-gis-edit]").addEventListener("click", () => {
      showRoadForm(props.id, props, screenX, screenY);
    });
    popupEl.querySelector("[data-gis-delete]").addEventListener("click", () => {
      showDeleteConfirm(
        {
          title: "Delete this road?",
          message: `"${props.name || "Unnamed Road"}" will be permanently removed from the map.`,
          onConfirm: () => {
            gisDeleteCustomRoad(props.id);
            renderRoads();
            if (typeof showToast === "function") showToast("Road deleted", gisIcon("trash"));
          },
        },
        screenX,
        screenY,
      );
    });
  }

  function showRoadForm(existingId, existing, screenX, screenY) {
    hidePopup();
    // Creating: the road type was already picked in the draw panel — show it
    // as a fixed line. Editing keeps the swatch picker to change it.
    const presetMeta = !existingId ? GIS_ROAD_TYPE_META[state.drawSubtype] : null;
    const typeRowHtml = presetMeta
      ? `<div class="gis-pin-form-static"><span class="gis-swatch-dot" style="background:${presetMeta.color}"></span>${escapeHtml(presetMeta.label)}</div>`
      : `<label class="gis-pin-form-label">Road Type
          ${swatchPickerHtml(GIS_ROAD_TYPE_META, existing?.roadType, "roadType")}
        </label>`;
    formEl.innerHTML = `
      <div class="gis-pin-form-title">${existingId ? "Edit Road" : "Draw Road"}</div>
      ${typeRowHtml}
      <label class="gis-pin-form-label">Road Name
        <input type="text" class="gis-pin-form-input" data-f="name" placeholder="e.g. Purok 3 Access Road" value="${existing ? escapeHtml(existing.name || "") : ""}" />
      </label>
      <div class="gis-pin-form-actions">
        <button type="button" class="btn btn-sm btn-outline" data-gis-cancel>Cancel</button>
        <button type="button" class="btn btn-sm btn-gold" data-gis-save>Save Road</button>
      </div>
    `;
    formEl.hidden = false;
    positionFloatingEl(formEl, screenX, screenY, container);
    if (!presetMeta) wireSwatchPicker("roadType");
    formEl.querySelector("[data-gis-cancel]").addEventListener("click", (e) => {
      e.stopPropagation();
      hideForm();
      if (!existingId) cancelDrawing();
    });
    formEl.querySelector("[data-gis-save]").addEventListener("click", (e) => {
      e.stopPropagation();
      const name = formEl.querySelector('[data-f="name"]').value.trim();
      const type = presetMeta ? state.drawSubtype : getSwatchValue("roadType", "local");
      if (!name) {
        formEl.querySelector('[data-f="name"]').focus();
        return;
      }
      if (existingId) {
        gisUpdateCustomRoad(existingId, name, type);
      } else {
        gisAddCustomRoad(state.drawPoints.slice(), name, type);
        finishDrawing();
      }
      hideForm();
      renderRoads();
      if (typeof showToast === "function") showToast("Road saved", gisIcon("road"));
    });
    formEl.addEventListener("click", (e) => e.stopPropagation());
  }

  // ───────── Vegetation (OSM context + custom). Custom areas are fully
  // taggable/deletable; every area (OSM-sourced or custom) can be trimmed
  // with the cut tool, which punches a hole where the user traces. ─────────
  function vegetationInfoHtml(feature) {
    const props = feature.properties;
    const meta = GIS_VEGETATION_KIND_META[props.kind] || { label: props.kind || "Vegetation", icon: "grass" };
    const trimmed = (gisLoadVegetationCuts()[props.id] || []).length > 0;
    return `
      <div class="gis-popup-title">${gisIcon(meta.icon)} ${escapeHtml(meta.label)}</div>
      ${props.notes ? `<div class="gis-popup-notes">${escapeHtml(props.notes)}</div>` : ""}
      ${trimmed ? `<div class="gis-popup-cat">Area has been trimmed</div>` : ""}
    `;
  }

  // Builds (or rebuilds) a <mask> that's white everywhere except the traced
  // cut ring(s), which are painted black. Applying this to the vegetation
  // path via `mask="url(#...)"` means a cut can only hide pixels the path
  // itself already paints — tracing outside the vegetation's outline simply
  // has no effect, instead of showing up as a brand new filled shape.
  function buildVegetationCutMask(vegId, cutRings) {
    const maskId = `${defsId}-vegmask-${vegId}`;
    const existing = defsEl.querySelector(`#${CSS.escape(maskId)}`);
    if (existing) existing.remove();

    const mask = document.createElementNS("http://www.w3.org/2000/svg", "mask");
    mask.setAttribute("id", maskId);
    mask.setAttribute("class", "gis-veg-cut-mask");
    mask.setAttribute("maskUnits", "userSpaceOnUse");
    mask.innerHTML =
      `<rect x="0" y="0" width="1000" height="1000" fill="white"/>` +
      cutRings.map((ring) => `<path d="${gisPolygonToPath([ring], project)}" fill="black"/>`).join("");
    defsEl.appendChild(mask);
    return maskId;
  }

  function renderVegetationFeature(feature, isCustom) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", gisGeometryToPath(feature.geometry, project));
    path.setAttribute("class", "gis-vegetation gis-vegetation-" + (feature.properties.kind || "default"));
    // Surrounding-context vegetation: faded, no hover/cut interactions — and
    // not drawn at all while the outside-the-border toggle is off.
    if (!featureInsideBoundary(feature)) {
      if (!state.showOutside) return;
      path.classList.add("gis-vegetation-outside");
      vegetationLayer.appendChild(path);
      return;
    }
    const cuts = gisLoadVegetationCuts()[feature.properties.id];
    if (cuts && cuts.length) {
      path.setAttribute("mask", `url(#${buildVegetationCutMask(feature.properties.id, cuts)})`);
    }
    attachFeatureInteraction(path, {
      hoverHtml: () => vegetationInfoHtml(feature),
      onOpen: (evt) => {
        const svgRect = svg.getBoundingClientRect();
        showVegetationPopup(feature.properties, isCustom, evt.clientX - svgRect.left, evt.clientY - svgRect.top);
      },
    });
    vegetationLayer.appendChild(path);
  }

  function renderVegetation() {
    vegetationLayer.innerHTML = "";
    defsEl.querySelectorAll(".gis-veg-cut-mask").forEach((el) => el.remove());
    if (!state.showVegetation) return;

    (vegetationGeojson?.features || []).forEach((feature) => {
      if (featureInHomeExtent(feature)) renderVegetationFeature(feature, false);
    });
    gisCustomVegetationFeatures().forEach((feature) => renderVegetationFeature(feature, true));
  }

  function showVegetationPopup(props, isCustom, screenX, screenY) {
    const meta = GIS_VEGETATION_KIND_META[props.kind] || { label: props.kind || "Vegetation", icon: "grass" };
    const hasCuts = (gisLoadVegetationCuts()[props.id] || []).length > 0;
    popupEl.innerHTML = `
      <div class="gis-popup-title">${gisIcon(meta.icon)} ${escapeHtml(meta.label)}</div>
      ${props.notes ? `<div class="gis-popup-notes">${escapeHtml(props.notes)}</div>` : ""}
      ${isCustom ? `<button type="button" class="gis-popup-action" data-gis-edit>Edit</button>` : ""}
      <button type="button" class="gis-popup-action" data-gis-cut>${gisIcon("scissors")} Cut area</button>
      ${hasCuts ? `<button type="button" class="gis-popup-action" data-gis-restore>${gisIcon("refresh")} Restore full shape</button>` : ""}
      ${isCustom ? `<button type="button" class="gis-popup-delete" data-gis-delete>Delete area</button>` : ""}
    `;
    showEditPopup(screenX, screenY);
    popupEl.querySelector("[data-gis-edit]")?.addEventListener("click", () => {
      showVegetationForm(props.id, props, screenX, screenY);
    });
    popupEl.querySelector("[data-gis-delete]")?.addEventListener("click", () => {
      showDeleteConfirm(
        {
          title: "Delete this vegetation area?",
          message: "The drawn area (and any cuts made to it) will be permanently removed.",
          onConfirm: () => {
            gisDeleteCustomVegetation(props.id);
            renderVegetation();
            if (typeof showToast === "function") showToast("Vegetation area deleted", gisIcon("trash"));
          },
        },
        screenX,
        screenY,
      );
    });
    popupEl.querySelector("[data-gis-cut]").addEventListener("click", () => {
      hidePopup();
      startVegetationCut(props.id);
    });
    popupEl.querySelector("[data-gis-restore]")?.addEventListener("click", () => {
      gisClearVegetationCuts(props.id);
      hidePopup();
      renderVegetation();
      if (typeof logAudit === "function")
        logAudit("MAP_VEGETATION_RESTORE", `Vegetation area ${props.id} restored to full shape (cuts cleared)`, "info", "map");
      if (typeof showToast === "function") showToast("Vegetation area restored", gisIcon("refresh"));
    });
  }

  // Enters the special "vegetation-cut" draw tool scoped to one vegetation
  // area: the next polygon the user traces is subtracted (as a hole) from
  // that area's shape rather than creating a new feature.
  function startVegetationCut(vegId) {
    hideForm();
    state.drawTool = "vegetation-cut";
    state.cutTargetVegId = vegId;
    state.drawPoints = [];
    renderDrawPreview();
    updateDrawUI();
  }

  function showVegetationForm(existingId, existing, screenX, screenY) {
    hidePopup();
    // Creating: the vegetation kind comes from the draw panel selection.
    const presetMeta = !existingId ? GIS_VEGETATION_KIND_META[state.drawSubtype] : null;
    const kindRowHtml = presetMeta
      ? `<div class="gis-pin-form-static">${gisIcon(presetMeta.icon)} ${escapeHtml(presetMeta.label)}</div>`
      : `<label class="gis-pin-form-label">Type
          <select class="gis-pin-form-input" data-f="kind">${optionsHtml(GIS_VEGETATION_KIND_META, existing?.kind)}</select>
        </label>`;
    formEl.innerHTML = `
      <div class="gis-pin-form-title">${existingId ? "Edit Vegetation Area" : "Draw Vegetation Area"}</div>
      ${kindRowHtml}
      <label class="gis-pin-form-label">Notes
        <textarea class="gis-pin-form-input" data-f="notes" placeholder="Optional notes">${existing ? escapeHtml(existing.notes || "") : ""}</textarea>
      </label>
      <div class="gis-pin-form-actions">
        <button type="button" class="btn btn-sm btn-outline" data-gis-cancel>Cancel</button>
        <button type="button" class="btn btn-sm btn-gold" data-gis-save>Save Area</button>
      </div>
    `;
    formEl.hidden = false;
    positionFloatingEl(formEl, screenX, screenY, container);
    formEl.querySelector("[data-gis-cancel]").addEventListener("click", (e) => {
      e.stopPropagation();
      hideForm();
      if (!existingId) cancelDrawing();
    });
    formEl.querySelector("[data-gis-save]").addEventListener("click", (e) => {
      e.stopPropagation();
      const kind = presetMeta ? state.drawSubtype : formEl.querySelector('[data-f="kind"]').value;
      const notes = formEl.querySelector('[data-f="notes"]').value.trim();
      if (existingId) {
        gisUpdateCustomVegetation(existingId, kind, notes);
      } else {
        const ring = state.drawPoints.concat([state.drawPoints[0]]);
        gisAddCustomVegetation(ring, kind, notes);
        finishDrawing();
      }
      hideForm();
      renderVegetation();
      if (typeof showToast === "function") showToast("Vegetation area saved", gisIcon("wheat"));
    });
    formEl.addEventListener("click", (e) => e.stopPropagation());
  }

  // ───────── Construction areas (custom only) ─────────
  function constructionInfoHtml(props) {
    const statusMeta = GIS_CONSTRUCTION_STATUS_META[props.status] || { label: props.status };
    return `
      <div class="gis-popup-title">${gisIcon("cone")} ${escapeHtml(props.name || "Construction Area")}</div>
      <div class="gis-popup-cat">${escapeHtml(statusMeta.label)}</div>
      ${props.notes ? `<div class="gis-popup-notes">${escapeHtml(props.notes)}</div>` : ""}
    `;
  }

  function renderConstruction() {
    constructionLayer.innerHTML = "";
    if (!state.showConstruction) return;

    gisAllConstructionFeatures().forEach((feature) => {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", gisGeometryToPath(feature.geometry, project));
      path.setAttribute("class", "gis-construction");
      path.setAttribute("stroke", `url(#${defsId}-construction-stripe)`);
      attachFeatureInteraction(path, {
        hoverHtml: () => constructionInfoHtml(feature.properties),
        onOpen: (evt) => {
          const svgRect = svg.getBoundingClientRect();
          showConstructionPopup(feature.properties, evt.clientX - svgRect.left, evt.clientY - svgRect.top);
        },
      });
      constructionLayer.appendChild(path);
    });
  }

  function showConstructionPopup(props, screenX, screenY) {
    popupEl.innerHTML =
      constructionInfoHtml(props) +
      `
      <button type="button" class="gis-popup-action" data-gis-edit>Edit</button>
      <button type="button" class="gis-popup-delete" data-gis-delete>Delete area</button>
    `;
    showEditPopup(screenX, screenY);
    popupEl.querySelector("[data-gis-edit]").addEventListener("click", () => {
      showConstructionForm(props.id, props, screenX, screenY);
    });
    popupEl.querySelector("[data-gis-delete]").addEventListener("click", () => {
      showDeleteConfirm(
        {
          title: "Delete this construction area?",
          message: `"${props.name || "Construction area"}" will be permanently removed from the map.`,
          onConfirm: () => {
            gisDeleteConstruction(props.id);
            renderConstruction();
            if (typeof showToast === "function") showToast("Construction area deleted", gisIcon("trash"));
          },
        },
        screenX,
        screenY,
      );
    });
  }

  function showConstructionForm(existingId, existing, screenX, screenY) {
    hidePopup();
    // Creating: the status comes from the draw panel selection.
    const presetMeta = !existingId ? GIS_CONSTRUCTION_STATUS_META[state.drawSubtype] : null;
    const statusOptions = optionsHtml(GIS_CONSTRUCTION_STATUS_META, existing?.status || "planned");
    const statusRowHtml = presetMeta
      ? `<div class="gis-pin-form-static">${gisIcon("cone")} ${escapeHtml(presetMeta.label)}</div>`
      : `<label class="gis-pin-form-label">Status
          <select class="gis-pin-form-input" data-f="status">${statusOptions}</select>
        </label>`;
    formEl.innerHTML = `
      <div class="gis-pin-form-title">${existingId ? "Edit Construction Area" : "Draw Construction Area"}</div>
      ${statusRowHtml}
      <label class="gis-pin-form-label">Name / Description
        <input type="text" class="gis-pin-form-input" data-f="name" placeholder="e.g. New barangay hall extension" value="${existing ? escapeHtml(existing.name || "") : ""}" />
      </label>
      <label class="gis-pin-form-label">Notes
        <textarea class="gis-pin-form-input" data-f="notes" placeholder="Optional notes">${existing ? escapeHtml(existing.notes || "") : ""}</textarea>
      </label>
      <div class="gis-pin-form-actions">
        <button type="button" class="btn btn-sm btn-outline" data-gis-cancel>Cancel</button>
        <button type="button" class="btn btn-sm btn-gold" data-gis-save>Save</button>
      </div>
    `;
    formEl.hidden = false;
    positionFloatingEl(formEl, screenX, screenY, container);
    formEl.querySelector("[data-gis-cancel]").addEventListener("click", (e) => {
      e.stopPropagation();
      hideForm();
      if (!existingId) cancelDrawing();
    });
    formEl.querySelector("[data-gis-save]").addEventListener("click", (e) => {
      e.stopPropagation();
      const name = formEl.querySelector('[data-f="name"]').value.trim();
      const status = presetMeta ? state.drawSubtype : formEl.querySelector('[data-f="status"]').value;
      const notes = formEl.querySelector('[data-f="notes"]').value.trim();
      if (!name) {
        formEl.querySelector('[data-f="name"]').focus();
        return;
      }
      if (existingId) {
        gisUpdateConstruction(existingId, name, status, notes);
      } else {
        const ring = state.drawPoints.concat([state.drawPoints[0]]);
        gisAddConstruction(ring, name, status, notes);
        finishDrawing();
      }
      hideForm();
      renderConstruction();
      if (typeof showToast === "function") showToast("Construction area saved", gisIcon("cone"));
    });
    formEl.addEventListener("click", (e) => e.stopPropagation());
  }

  // ───────── Hazard zones (custom only) ─────────

  // Who decided there is a hazard here, and when.
  //
  // A zone is a judgement, not a measurement: someone looked at a place and
  // called it a high-severity flood risk, and the briefing panel then ranks
  // the barangay's whole caseload by that call. So the zone says whose call it
  // is and how old it is — a "critical" marked eight months ago and a
  // "critical" marked this morning are not the same claim about the ground.
  //
  // STAFF ONLY, and not by checking anything here: the server sends these
  // fields to staff and omits them for everyone else, so on a visitor's map
  // there is nothing to render and this returns "". Which staff member drew a
  // circle is internal — the warning is public, the roster is not.
  //
  // The edit line appears only once a zone has actually been edited
  // (updatedAt is null until then) and is deliberately NOT folded into the
  // first line: the person who created the zone and the person who last
  // re-rated it are both worth naming, and replacing one with the other would
  // credit the current severity to whoever happened to draw the circle.
  function hazardByHtml(props) {
    const marked = gisWhen(props.createdAt);
    const edited = gisWhen(props.updatedAt);
    if (!marked && !edited) return "";
    // Who on one line, when on the next. Run together they overflow the
    // popup's 240px and wrap in the middle of a name, so "Marked by Liza
    // Bautista · Dec 7, 2026, 11:12 AM" breaks after "Dec 7," and the name
    // itself can land across two lines. Split, every wrap is a deliberate one.
    const line = (who, when) =>
      `<div class="gis-by-line"><span>${who}</span><time>${escapeHtml(when)}</time></div>`;
    const lines = [];
    if (marked)
      lines.push(
        line(
          props.createdBy
            ? `Marked by ${escapeHtml(props.createdBy)}`
            : // A zone from before authorship was recorded has a real time and
              // no name. Said plainly, because a bare "Marked 11 Sep 2026"
              // reads as though the name were being withheld.
              "Marked — author not recorded",
          marked,
        ),
      );
    if (edited)
      lines.push(
        line(
          props.updatedBy
            ? `Last edited by ${escapeHtml(props.updatedBy)}`
            : "Last edited",
          edited,
        ),
      );
    return `<div class="gis-popup-by">${lines.join("")}</div>`;
  }

  function hazardInfoHtml(props) {
    const meta = GIS_HAZARD_TYPE_META[props.hazardType] || { label: props.hazardType, icon: "warningTriangle" };
    return `
      <div class="gis-popup-title">${gisIcon(meta.icon)} ${escapeHtml(meta.label)}</div>
      <div class="gis-popup-cat">Severity: ${escapeHtml(props.severity || "medium")}</div>
      ${props.notes ? `<div class="gis-popup-notes">${escapeHtml(props.notes)}</div>` : ""}
      ${hazardByHtml(props)}
    `;
  }

  function renderHazards() {
    hazardLayer.innerHTML = "";
    if (!state.showHazard) return;

    gisAllHazardFeatures().forEach((feature) => {
      const hazardType = feature.properties.hazardType || "other";
      const severityClass = `gis-hazard-severity-${feature.properties.severity || "medium"}`;
      const [x, y] = project(...feature.geometry.coordinates);
      const el = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      el.setAttribute("cx", x);
      el.setAttribute("cy", y);
      el.setAttribute("r", feature.properties.radius || GIS_HAZARD_PING_RADIUS);
      el.setAttribute("fill", `url(#${defsId}-grad-${hazardType})`);
      el.setAttribute("class", `gis-hazard-ping ${severityClass}`);

      attachFeatureInteraction(el, {
        hoverHtml: () => hazardInfoHtml(feature.properties),
        onOpen: (evt) => {
          const svgRect = svg.getBoundingClientRect();
          showHazardPopup(feature.properties, evt.clientX - svgRect.left, evt.clientY - svgRect.top);
        },
      });
      hazardLayer.appendChild(el);
      // The zone flyToHazard() just landed on, ringed for a moment so the eye
      // finds the right circle among several.
      if (state.focusHazardId !== null && String(feature.properties.id) === state.focusHazardId) {
        hazardLayer.appendChild(
          gisSvgEl("circle", {
            cx: x,
            cy: y,
            r: feature.properties.radius || GIS_HAZARD_PING_RADIUS,
            class: "gis-hazard-focus-ring",
          }),
        );
      }
    });
  }

  // Accident/incident markers use the same teardrop pin the community reports
  // do: one flat colour, the type glyph knocked out of it in white, tip on the
  // spot. A marker the map has not drawn before drops in — see pinIsNew().
  function renderAccidents() {
    accidentsLayer.innerHTML = "";
    if (!state.showAccidents) return;

    gisAllAccidentFeatures().forEach((feature) => {
      const meta = GIS_ACCIDENT_TYPE_META[feature.properties.incidentType] || { icon: "alertCircle" };
      const [x, y] = project(...feature.geometry.coordinates);
      // Divide by zoom so the pin stays a constant, legible size on screen
      // regardless of zoom level (same reasoning as the draw-preview dots).
      const size = GIS_ACCIDENT_ICON_SIZE / state.zoom;
      const placing = pinIsNew(seenAccidentPins, feature.properties.id);
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("class", "gis-accident-icon gis-map-pin" + (placing ? " gis-pin-placing" : ""));
      g.setAttribute("transform", gisPinTransform(x, y, size));
      g.innerHTML = gisPinInnerHtml(gisPinGlyphHtml(meta.icon), placing);

      attachFeatureInteraction(g, {
        hoverHtml: () => accidentInfoHtml(feature.properties),
        onOpen: (evt) => {
          const svgRect = svg.getBoundingClientRect();
          showAccidentPopup(feature.properties, evt.clientX - svgRect.left, evt.clientY - svgRect.top);
        },
      });
      accidentsLayer.appendChild(g);
    });
  }

  function accidentInfoHtml(props) {
    const meta = GIS_ACCIDENT_TYPE_META[props.incidentType] || { label: props.incidentType, icon: "alertCircle" };
    return `
      <div class="gis-popup-title">${gisIcon(meta.icon)} ${escapeHtml(meta.label)}</div>
      ${props.notes ? `<div class="gis-popup-notes">${escapeHtml(props.notes)}</div>` : ""}
    `;
  }

  function showHazardPopup(props, screenX, screenY) {
    popupEl.innerHTML =
      hazardInfoHtml(props) +
      `
      <button type="button" class="gis-popup-action" data-gis-edit>Edit</button>
      <button type="button" class="gis-popup-delete" data-gis-delete>Delete zone</button>
    `;
    showEditPopup(screenX, screenY);
    popupEl.querySelector("[data-gis-edit]").addEventListener("click", () => {
      showHazardForm(props.id, props, screenX, screenY);
    });
    popupEl.querySelector("[data-gis-delete]").addEventListener("click", () => {
      showDeleteConfirm(
        {
          title: "Delete this hazard zone?",
          message: "The hazard marker and its radius will be permanently removed from the map.",
          onConfirm: () => {
            gisDeleteHazard(props.id);
            renderHazards();
            if (typeof showToast === "function") showToast("Hazard zone deleted", gisIcon("trash"));
          },
        },
        screenX,
        screenY,
      );
    });
  }

  function showHazardForm(existingId, existing, screenX, screenY, pingData) {
    hidePopup();
    // Creating (pingData set): the hazard type comes from the draw panel.
    const presetMeta = !existingId ? GIS_HAZARD_TYPE_META[state.drawSubtype] : null;
    // A new hazard starts with no severity picked — "Medium" by default was a
    // judgement nobody made. An existing one shows what it was saved as.
    const severityOptions =
      (existing?.severity ? "" : `<option value="">Select severity</option>`) +
      ["low", "medium", "high"]
        .map((s) => `<option value="${s}" ${existing?.severity === s ? "selected" : ""}>${s[0].toUpperCase() + s.slice(1)}</option>`)
        .join("");
    const title = existingId ? "Edit Hazard Zone" : "Mark Hazard Area";
    const typeRowHtml = presetMeta
      ? `<div class="gis-pin-form-static">${gisIcon(presetMeta.icon)} ${escapeHtml(presetMeta.label)}</div>`
      : `<label class="gis-pin-form-label">Hazard Type
          <select class="gis-pin-form-input" data-f="type">${optionsHtml(GIS_HAZARD_TYPE_META, existing?.hazardType)}</select>
        </label>`;
    formEl.innerHTML = `
      <div class="gis-pin-form-title">${title}</div>
      ${typeRowHtml}
      <label class="gis-pin-form-label">Severity
        <select class="gis-pin-form-input" data-f="severity">${severityOptions}</select>
      </label>
      <label class="gis-pin-form-label">Notes
        <textarea class="gis-pin-form-input" data-f="notes" placeholder="Optional notes">${existing ? escapeHtml(existing.notes || "") : ""}</textarea>
      </label>
      <div class="gis-pin-form-actions">
        <button type="button" class="btn btn-sm btn-outline" data-gis-cancel>Cancel</button>
        <button type="button" class="btn btn-sm btn-gold" data-gis-save>Save Hazard</button>
      </div>
    `;
    formEl.hidden = false;
    positionFloatingEl(formEl, screenX, screenY, container);
    formEl.querySelector("[data-gis-cancel]").addEventListener("click", (e) => {
      e.stopPropagation();
      hideForm();
    });
    formEl.querySelector("[data-gis-save]").addEventListener("click", (e) => {
      e.stopPropagation();
      const hazardType = presetMeta ? state.drawSubtype : formEl.querySelector('[data-f="type"]').value;
      const severitySelect = formEl.querySelector('[data-f="severity"]');
      const severity = severitySelect.value;
      const notes = formEl.querySelector('[data-f="notes"]').value.trim();
      if (!severity) {
        if (window.Motion) Motion.reject(severitySelect, "Choose how severe the hazard is.");
        else severitySelect.focus();
        return;
      }
      if (existingId) {
        gisUpdateHazard(existingId, hazardType, severity, notes);
      } else if (pingData) {
        gisAddHazardPing(pingData.point, pingData.radius, hazardType, severity, notes);
      }
      hideForm();
      renderHazards();
      if (typeof showToast === "function") showToast("Hazard zone saved", gisIcon("warningTriangle"));
    });
    formEl.addEventListener("click", (e) => e.stopPropagation());
  }

  function showAccidentPopup(props, screenX, screenY) {
    popupEl.innerHTML =
      accidentInfoHtml(props) +
      `
      <button type="button" class="gis-popup-action" data-gis-edit>Edit</button>
      <button type="button" class="gis-popup-delete" data-gis-delete>Delete marker</button>
    `;
    showEditPopup(screenX, screenY);
    popupEl.querySelector("[data-gis-edit]").addEventListener("click", () => {
      showAccidentForm(props.id, props, screenX, screenY);
    });
    popupEl.querySelector("[data-gis-delete]").addEventListener("click", () => {
      showDeleteConfirm(
        {
          title: "Delete this accident marker?",
          message: "The incident marker will be permanently removed from the map.",
          onConfirm: () => {
            gisDeleteAccident(props.id);
            renderAccidents();
            if (typeof showToast === "function") showToast("Accident marker deleted", gisIcon("trash"));
          },
        },
        screenX,
        screenY,
      );
    });
  }

  function showAccidentForm(existingId, existing, screenX, screenY, pingPoint) {
    hidePopup();
    // Creating (pingPoint set): the incident type comes from the draw panel.
    const presetMeta = !existingId ? GIS_ACCIDENT_TYPE_META[state.drawSubtype] : null;
    const title = existingId ? "Edit Accident Marker" : "Mark Accident";
    const typeRowHtml = presetMeta
      ? `<div class="gis-pin-form-static">${gisIcon(presetMeta.icon)} ${escapeHtml(presetMeta.label)}</div>`
      : `<label class="gis-pin-form-label">Incident Type
          <select class="gis-pin-form-input" data-f="type">${optionsHtml(GIS_ACCIDENT_TYPE_META, existing?.incidentType)}</select>
        </label>`;
    formEl.innerHTML = `
      <div class="gis-pin-form-title">${title}</div>
      ${typeRowHtml}
      <label class="gis-pin-form-label">Notes
        <textarea class="gis-pin-form-input" data-f="notes" placeholder="Optional notes">${existing ? escapeHtml(existing.notes || "") : ""}</textarea>
      </label>
      <div class="gis-pin-form-actions">
        <button type="button" class="btn btn-sm btn-outline" data-gis-cancel>Cancel</button>
        <button type="button" class="btn btn-sm btn-gold" data-gis-save>Save</button>
      </div>
    `;
    formEl.hidden = false;
    positionFloatingEl(formEl, screenX, screenY, container);
    formEl.querySelector("[data-gis-cancel]").addEventListener("click", (e) => {
      e.stopPropagation();
      hideForm();
    });
    formEl.querySelector("[data-gis-save]").addEventListener("click", (e) => {
      e.stopPropagation();
      const incidentType = presetMeta ? state.drawSubtype : formEl.querySelector('[data-f="type"]').value;
      const notes = formEl.querySelector('[data-f="notes"]').value.trim();
      if (existingId) {
        gisUpdateAccident(existingId, incidentType, notes);
      } else if (pingPoint) {
        gisAddAccident(pingPoint, incidentType, notes);
      }
      hideForm();
      renderAccidents();
      if (typeof showToast === "function") showToast("Accident marked", gisIcon("siren"));
    });
    formEl.addEventListener("click", (e) => e.stopPropagation());
  }

  // ───────── Report-density heat map ─────────
  // Every point the barangay has on record for the selected type: community /
  // blotter reports plus the legacy staff accident markers, resolved ones
  // included — a hotspot is a historical fact, and hiding closed cases would
  // make a junction that floods every rainy season look safe in the dry
  // months.
  function heatPoints() {
    const type = state.heatType || "all";
    const pts = [];
    gisAllCommunityReports().forEach((r) => {
      if (!Array.isArray(r.point)) return;
      if (type !== "all" && r.reportType !== type) return;
      pts.push(r.point);
    });
    gisAllAccidentFeatures().forEach((f) => {
      if (type !== "all" && f.properties.incidentType !== type) return;
      pts.push(f.geometry.coordinates);
    });
    return pts;
  }

  // Last render's summary, so the host page can label its legend with real
  // numbers instead of guessing.
  let heatSummary = { total: 0, max: 0, cells: 0 };

  // One blur filter per map instance, created on first use and reused by every
  // later render. Applied to the whole group: blurring each cell on its own
  // would leave the seams between them visible.
  let heatFilterId = null;
  function ensureHeatFilter() {
    if (heatFilterId) return heatFilterId;
    heatFilterId = `gis-heat-blur-${++gisDefsCounter}`;
    // userSpaceOnUse over the whole 0..1000 viewBox plus a margin: the default
    // bounding-box region is a percentage of the cells being filtered, so a
    // lone cell would have its glow clipped to a few units either side.
    defsEl.insertAdjacentHTML(
      "beforeend",
      `<filter id="${heatFilterId}" filterUnits="userSpaceOnUse" x="-120" y="-120" width="1240" height="1240">
         <feGaussianBlur stdDeviation="${GIS_HEAT_BLUR}" />
       </filter>`,
    );
    heatLayer.setAttribute("filter", `url(#${heatFilterId})`);
    return heatFilterId;
  }

  function renderHeat() {
    heatLayer.innerHTML = "";
    heatSummary = { total: 0, max: 0, cells: 0 };
    if (!state.showHeat) return;

    // Bin into a sparse map keyed "col:row" — the grid is 45×45 but almost all
    // of it is empty, so allocating the full matrix would be wasted work.
    const bins = new Map();
    let max = 0;
    const points = heatPoints();
    points.forEach((coord) => {
      const [x, y] = project(coord[0], coord[1]);
      const col = Math.floor(x / GIS_HEAT_CELL);
      const row = Math.floor(y / GIS_HEAT_CELL);
      const key = col + ":" + row;
      const n = (bins.get(key) || 0) + 1;
      bins.set(key, n);
      if (n > max) max = n;
    });
    heatSummary = { total: points.length, max: max, cells: bins.size };
    if (!bins.size) return;
    ensureHeatFilter();

    // Intensity is the cell's count against the busiest cell. When nothing has
    // happened twice in the same place (max === 1) every cell sits at the cool
    // end — a scatter of one-off reports must not be painted as a barangay on
    // fire. Opacity has a floor so a single cell is still visible at all.
    const parts = [];
    bins.forEach((count, key) => {
      const [col, row] = key.split(":").map(Number);
      const t = max <= 1 ? 0 : (count - 1) / (max - 1);
      const opacity = 0.3 + 0.5 * t;
      parts.push(
        `<rect x="${col * GIS_HEAT_CELL}" y="${row * GIS_HEAT_CELL}" width="${GIS_HEAT_CELL}" height="${GIS_HEAT_CELL}" fill="${gisHeatColor(t)}" fill-opacity="${opacity.toFixed(3)}"></rect>`,
      );
    });
    heatLayer.innerHTML = parts.join("");
  }

  // ───────── Community Reports (resident-submitted concern pins) ─────────
  function renderReports() {
    reportsLayer.innerHTML = "";
    // The report the Blotter's "View on Map" sent us to. It is drawn whatever
    // the layer toggle and the resolved filter say, and ringed, so the fly-to
    // lands on something the user can actually see — a resolved report used to
    // fly the camera to an empty patch of map.
    const focusId = state.focusReportId == null ? null : String(state.focusReportId);
    if (state.showReports || focusId) {
      gisAllReportFeatures().forEach((feature) => {
        const props = feature.properties;
        const focused = focusId !== null && String(props.id) === focusId;
        if (!focused && !state.showReports) return;
        // Resolved concerns drop off the map — they live on only in the history.
        if (props.resolved && !focused) return;
        // The front page leaves off the kinds staff have hidden in Pin
        // Settings. Until that setting has been read it draws no report pins
        // at all, rather than flashing ones that are about to disappear.
        if (anonymous && (gisPublicPinsHidden === null || gisPublicPinsHidden.includes(props.reportType)))
          return;
        const [x, y] = project(...feature.geometry.coordinates);
        // Constant on-screen size (same trick as accidents), and anchored so
        // the pin's TIP — not its centre — sits on the reported location.
        const size = GIS_REPORT_ICON_SIZE / state.zoom;
        const meta = GIS_REPORT_TYPE_META[props.reportType] || GIS_REPORT_TYPE_META.other;
        // A teardrop in one flat colour with the type glyph knocked out of it
        // in white — nothing behind the glyph. The colour says who filed it
        // (resident green / official navy); the glyph says what it was.
        const official = ["Admin", "Officer", "Staff"].includes(props.reporterRole || "");
        const placing = pinIsNew(seenReportPins, props.id);
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.setAttribute(
          "class",
          "gis-report-pin gis-map-pin" +
            (official ? " gis-report-pin-official" : "") +
            (focused ? " gis-report-pin-focus" : "") +
            (placing ? " gis-pin-placing" : "")
        );
        g.setAttribute("transform", gisPinTransform(x, y, size));
        // The fly-to halo goes in FRONT of the pin markup so it is painted
        // first and reads as a glow behind the head, not a ring around it.
        g.innerHTML =
          (focused ? `<circle class="gis-pin-halo" cx="12" cy="12.6" r="11.5"></circle>` : "") +
          gisPinInnerHtml(gisPinGlyphHtml(meta.icon), placing);
        attachReportInteraction(g, props);
        reportsLayer.appendChild(g);
      });
    }
    // The incident modal's "pick a location" marker — drawn on top of the
    // report pins (and independent of the reports layer's visibility) so the
    // resident can always see the spot they just chose.
    if (state.pickMode && state.pickPoint) {
      const [x, y] = project(...state.pickPoint);
      const size = GIS_REPORT_ICON_SIZE / state.zoom;
      // Every move of the marker is a placement, so it drops in again each
      // time the resident picks a different spot — that drop IS the feedback
      // that the click registered — but not on a redraw that left it where it
      // already was (a pan, a zoom, a layer toggle).
      const key = state.pickPoint.join(",");
      const placing = key !== lastPickPinKey;
      lastPickPinKey = key;
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("class", "gis-pick-pin gis-map-pin" + (placing ? " gis-pin-placing" : ""));
      g.setAttribute("transform", gisPinTransform(x, y, size));
      g.innerHTML = gisPinInnerHtml(
        `<circle class="gis-pin-dot" cx="12" cy="12.6" r="4.4"></circle>`,
        placing,
      );
      reportsLayer.appendChild(g);
    }
  }

  function reportHoverHtml(props) {
    const meta = GIS_REPORT_TYPE_META[props.reportType] || GIS_REPORT_TYPE_META.other;
    const comment = props.comment || "";
    const truncated = comment.length > 90 ? comment.slice(0, 90).trimEnd() + "…" : comment;
    // Anonymous embeds omit the reporter's name — just "a resident".
    const reportedBy = anonymous ? "a resident" : props.reporter?.name || "Resident";
    return `
      <div class="gis-popup-title">${gisIcon(meta.icon)} ${escapeHtml(props.title || meta.label)}</div>
      <div class="gis-popup-cat">Reported by ${escapeHtml(reportedBy)} · ${escapeHtml(gisTimeAgo(props.createdAt))}</div>
      ${truncated ? `<div class="gis-popup-notes">${escapeHtml(truncated)}</div>` : ""}
      ${
        blotterLinks
          ? `<div class="gis-popup-actions-row">
               <button type="button" class="gis-popup-action" data-gis-report-more>See more</button>
               ${blotterBtnHtml}
             </div>`
          : `<button type="button" class="gis-popup-action" data-gis-report-more>See more</button>`
      }
    `;
  }

  // Hover card + "See more" wiring, shared by pin hover and the report feed's
  // flyToReport.
  function openReportHoverCard(props, screenX, screenY) {
    showHoverCard(reportHoverHtml(props), screenX, screenY);
    popupEl.querySelector("[data-gis-report-more]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      // Expand in place — reuse the card's current position.
      const left = parseFloat(popupEl.style.left) || 0;
      const top = parseFloat(popupEl.style.top) || 0;
      showExpandedReportCard(props, left, top + 10);
    });
    wireBlotterLink(props);
  }

  // Full-detail card: complete comment, submission time, and the reporter's
  // details (avatar/name/role/purok). Stays open until explicitly dismissed.
  function showExpandedReportCard(props, screenX, screenY) {
    const meta = GIS_REPORT_TYPE_META[props.reportType] || GIS_REPORT_TYPE_META.other;
    const reporter = props.reporter || {};
    const when = props.createdAt
      ? new Date(props.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
      : "";
    // Anonymous embeds show a generic reporter identity only.
    const reporterName = anonymous ? "Resident" : reporter.name || "Resident";
    const reporterInitials = anonymous ? "R" : reporter.initials || (reporter.name || "?").charAt(0);
    const reporterSub = anonymous
      ? "Community report"
      : [reporter.role || "Resident", reporter.purok].filter(Boolean).join(" · ");
    popupEl.innerHTML = `
      <button type="button" class="gis-popup-close" data-gis-report-close aria-label="Close report details">${gisIcon("cancelX")}</button>
      <div class="gis-report-card-head">
        <div class="gis-report-avatar">${escapeHtml(reporterInitials)}</div>
        <div class="gis-report-reporter">
          <div class="gis-report-reporter-name">${escapeHtml(reporterName)}</div>
          <div class="gis-report-reporter-sub">${escapeHtml(reporterSub)}</div>
        </div>
      </div>
      <div class="gis-popup-title">${gisIcon(meta.icon)} ${escapeHtml(props.title || meta.label)}</div>
      <div class="gis-popup-cat">${escapeHtml(meta.label)}${when ? ` · ${escapeHtml(when)}` : ""}</div>
      ${props.comment ? `<div class="gis-popup-notes">${escapeHtml(props.comment)}</div>` : ""}
      ${blotterLinks ? blotterBtnHtml : ""}
      ${
        // Resolving is a plain moderation action available to MIS staff any time
        // (no need to arm Edit Mode); deleting stays gated behind Edit Mode as a
        // destructive action. Public/anonymous embeds get neither.
        editable && (!props.resolved || state.editMode)
          ? `<div class="gis-popup-actions-row">
               ${props.resolved ? "" : `<button type="button" class="gis-popup-resolve" data-gis-report-resolve>${gisIcon("check")} Mark as resolved</button>`}
               ${state.editMode ? `<button type="button" class="gis-popup-delete" data-gis-report-delete>Delete report</button>` : ""}
             </div>`
          : ""
      }
    `;
    popupEl.classList.remove("gis-popup-readonly");
    popupEl.classList.add("gis-popup-hoverable", "gis-popup-expanded");
    popupEl.hidden = false;
    cancelHidePopup();
    positionFloatingEl(popupEl, screenX, screenY, container);

    popupEl.querySelector("[data-gis-report-close]").addEventListener("click", (e) => {
      e.stopPropagation();
      hidePopup();
    });
    wireBlotterLink(props);
    // Staff moderation: resolving clears the pin off the map and out of the
    // active feed; it remains in the View All history where it can be reopened.
    popupEl.querySelector("[data-gis-report-resolve]")?.addEventListener("click", () => {
      gisSetCommunityReportResolved(props.id, true);
      hidePopup();
      renderReports();
      if (typeof renderReportFeed === "function") renderReportFeed();
      if (typeof showToast === "function") showToast("Concern marked as resolved", gisIcon("check"));
    });
    // Staff moderation: deletable from the MIS embed while edit mode is on.
    popupEl.querySelector("[data-gis-report-delete]")?.addEventListener("click", () => {
      showDeleteConfirm(
        {
          title: "Delete this community report?",
          message: `"${props.title || "This report"}" by ${props.reporter?.name || "a resident"} will be permanently removed.`,
          onConfirm: () => {
            gisDeleteCommunityReport(props.id);
            renderReports();
            // Keep the MIS GIS page's "Recent Community Reports" feed in sync.
            if (typeof renderReportFeed === "function") renderReportFeed();
            if (typeof showToast === "function") showToast("Community report deleted", gisIcon("trash"));
          },
        },
        screenX,
        screenY,
      );
    });
  }

  // "View in Blotter" on either report card: off to the Blotter page, which
  // opens this report's full record on arrival (gisOpenInBlotter).
  function wireBlotterLink(props) {
    popupEl.querySelector("[data-gis-report-blotter]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      gisOpenInBlotter(props.id);
    });
  }

  function attachReportInteraction(g, props) {
    g.classList.add("gis-interactive-feature");
    g.addEventListener("mouseenter", (evt) => {
      if (state.drawTool || state.reportMode || state.pickMode || expandedCardOpen()) return;
      cancelHidePopup();
      const svgRect = svg.getBoundingClientRect();
      openReportHoverCard(props, evt.clientX - svgRect.left, evt.clientY - svgRect.top);
    });
    g.addEventListener("mouseleave", () => {
      if (expandedCardOpen()) return;
      scheduleHidePopup();
    });
    // Click (and tap — touch devices have no hover) opens the full card
    // directly; doubles as a shortcut past the hover step.
    g.addEventListener("click", (evt) => {
      if (state.drawTool || state.reportMode || state.pickMode) return;
      evt.stopPropagation();
      const svgRect = svg.getBoundingClientRect();
      showExpandedReportCard(props, evt.clientX - svgRect.left, evt.clientY - svgRect.top);
    });
  }

  // ── Report placement mode — a one-shot, resident-safe pin drop. Fully
  // independent of editMode/drawTool so public embeds never expose editing.
  function updateReportModeUI() {
    container.classList.toggle("gis-reporting", state.reportMode);
    refreshMapHint();
  }

  // One hint pill along the map's bottom edge, shared by the modes that are not
  // dock tools. They do not overlap in practice — report and pick modes live on
  // resident-facing embeds, measuring on staff ones — but if they did, the pin
  // drop would win: it is the one waiting on the user.
  function refreshMapHint() {
    // A message from the locate button outranks the standing instruction: it
    // answers something the user just pressed, and the instruction is still
    // true underneath it.
    if (locateMessage) {
      reportHintEl.hidden = false;
      reportHintEl.textContent = locateMessage.text;
      reportHintEl.classList.toggle("gis-hint-error", locateMessage.bad);
      reportHintEl.classList.remove("gis-map-hint-top");
      if (locateBtn) locateBtn.hidden = !(state.reportMode || state.pickMode);
      return;
    }
    reportHintEl.classList.remove("gis-hint-error");
    const text = state.reportMode
      ? MAP_HINTS.report
      : state.pickMode
        ? gisSay("mapPickHint", MAP_HINTS.pick)
        : state.drawTool === "measure"
          ? MAP_HINTS.measure
          : "";
    reportHintEl.hidden = !text;
    reportHintEl.textContent = text;
    reportHintEl.classList.toggle("gis-map-hint-top", text === MAP_HINTS.measure);
    // The locate button only means anything while a pin is actually being
    // placed. Outside those two modes there is nothing for a coordinate to do.
    if (locateBtn) locateBtn.hidden = !(state.reportMode || state.pickMode);
  }

  // -- "Use my location" ---------------------------------------------------
  // Finding your own roof on a map of three thousand roofs is the hardest part
  // of filing a report, and the phone already knows where it is. This drops
  // the pin there, after checking the one thing that matters: that "there" is
  // inside the barangay. This map covers Conde Labak and nothing else, so a
  // coordinate from the next town cannot be pinned on it at all, and saying so
  // plainly is more use than a pin landing off the edge of the drawing.
  let locateMessage = null;
  let locateTimer = null;

  function sayLocate(text, bad) {
    locateMessage = text ? { text: text, bad: !!bad } : null;
    window.clearTimeout(locateTimer);
    refreshMapHint();
    if (text)
      locateTimer = window.setTimeout(
        function () {
          locateMessage = null;
          refreshMapHint();
        },
        bad ? 9000 : 3000
      );
  }

  function browserLocation() {
    return new Promise(function (resolve) {
      if (!navigator.geolocation)
        return resolve({
          ok: false,
          message: gisSay(
            "locateNoSupport",
            "This browser cannot share your location. Tap the spot on the map instead."
          ),
        });
      // Browsers refuse location outright on a plain http:// address and
      // report it as a denied permission, which sends people hunting through
      // their browser settings for a switch that would not have helped. Say
      // what is actually wrong.
      if (window.isSecureContext === false)
        return resolve({
          ok: false,
          message: gisSay(
            "locateInsecure",
            "Your browser only shares your location with pages opened over a secure (https) address. Tap the spot on the map instead."
          ),
        });
      navigator.geolocation.getCurrentPosition(
        function (pos) {
          resolve({
            ok: true,
            point: [pos.coords.longitude, pos.coords.latitude],
            accuracy: Number(pos.coords.accuracy) || null,
          });
        },
        function (err) {
          // The failures a person can actually do something about, each said
          // as the thing to do rather than as the name of the error.
          const message =
            err && err.code === 1
              ? gisSay(
                  "locateDenied",
                  "This page is not allowed to see your location. Allow it in your browser, or tap the spot on the map instead."
                )
              : err && err.code === 3
                ? gisSay(
                    "locateTimeout",
                    "Finding your location took too long. Try again, or tap the spot on the map instead."
                  )
                : gisSay(
                    "locateUnavailable",
                    "Your location could not be found. Check that location is turned on, or tap the spot on the map instead."
                  );
          resolve({ ok: false, message: message });
        },
        // maximumAge 0: always take a fresh reading. A cached fix can be
        // minutes and streets old, and this pin is the answer to "where did
        // it happen" — a position from where the phone was last time is
        // worse than no position, because nothing about it looks wrong.
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });
  }

  async function locateAndPin() {
    if (!state.reportMode && !state.pickMode) return { ok: false };
    if (locateBtn) {
      locateBtn.disabled = true;
      locateBtn.classList.add("is-busy");
    }
    sayLocate(gisSay("locateFinding", "Finding where you are…"), false);
    try {
      const got = await browserLocation();
      if (!got.ok) {
        sayLocate(got.message, true);
        return { ok: false, message: got.message };
      }
      if (!gisPointInRing(got.point, boundaryRing)) {
        // Just the fact. The pin is still placed by tapping the map, which the
        // hint under it already says, so repeating it here only buries the one
        // thing this message exists to report.
        const message = gisSay("locateOutside", "You are not inside Barangay Conde Labak.");
        sayLocate(message, true);
        return { ok: false, outside: true, message: message };
      }

      // Inside: drop the pin exactly where a tap would have put it.
      if (state.pickMode) {
        state.pickPoint = got.point;
        renderReports();
        if (state.pickCallback) state.pickCallback(got.point);
        // A phone indoors or on Wi-Fi location can be off by hundreds of
        // metres and still report a fix. Past GIS_LOCATE_ROUGH_M the pin is
        // kept but the reporter is told how rough it is, so they can tap the
        // real spot instead of trusting a pin that only looks exact.
        if (got.accuracy && got.accuracy > GIS_LOCATE_ROUGH_M)
          sayLocate(
            gisSay(
              "locateRough",
              "Pinned, but your phone only knows your location to within about {m} m. Tap the exact spot if the pin is wrong."
            ).replace("{m}", String(Math.round(got.accuracy))),
            true
          );
        else sayLocate(gisSay("locatePinned", "Pinned where you are."), false);
      } else {
        sayLocate(null);
      }
      flyToPoint(got.point);
      if (state.reportMode) {
        // The form opens over the middle of the map, which is where the camera
        // has just put the spot.
        const rect = container.getBoundingClientRect();
        showCommunityReportForm(got.point, rect.width / 2, rect.height / 2);
      }
      return { ok: true, point: got.point };
    } finally {
      if (locateBtn) {
        locateBtn.disabled = false;
        locateBtn.classList.remove("is-busy");
      }
    }
  }

  // Camera move only. flyToRecord() is the same arithmetic plus the hover card
  // for a report that already exists, which is not what this is.
  function flyToPoint(point) {
    const lng = Number(point && point[0]);
    const lat = Number(point && point[1]);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false;
    const [localX, localY] = project(lng, lat);
    const zoom = Math.min(Math.max(state.zoom, 10), maxZoom);
    hidePopup();
    animateView({ zoom, panX: 500 - zoom * localX, panY: 500 - zoom * localY }, 650);
    return true;
  }

  function beginCommunityReport(reporter) {
    state.reportMode = true;
    state.pendingReporter = reporter || null;
    hidePopup();
    hideForm();
    updateReportModeUI();
  }

  function cancelCommunityReport() {
    state.reportMode = false;
    state.pendingReporter = null;
    hideForm();
    updateReportModeUI();
  }

  // ── Location-pick mode — a lightweight point picker used by the "File an
  // Incident" modal's embedded map. Unlike beginCommunityReport (which opens
  // the map's own concern form on click), this only captures a coordinate,
  // drops a marker, and reports it back through the callback; the modal owns
  // the form and the actual persistence. Re-clicking moves the marker.
  function updatePickModeUI() {
    container.classList.toggle("gis-reporting", state.pickMode);
    refreshMapHint();
  }

  function beginLocationPick(onPick) {
    state.pickMode = true;
    state.pickCallback = typeof onPick === "function" ? onPick : null;
    state.pickPoint = null;
    hidePopup();
    hideForm();
    updatePickModeUI();
    renderReports();
  }

  function endLocationPick() {
    state.pickMode = false;
    state.pickCallback = null;
    state.pickPoint = null;
    updatePickModeUI();
    renderReports();
  }

  function showCommunityReportForm(point, screenX, screenY) {
    hidePopup();
    formEl.innerHTML = `
      <div class="gis-pin-form-title">Report a Concern</div>
      <label class="gis-pin-form-label">Concern Type
        <select class="gis-pin-form-input" data-f="type"><option value="">Select the type of concern</option>${optionsHtml(GIS_REPORT_TYPE_META)}</select>
      </label>
      <label class="gis-pin-form-label">Title
        <input type="text" class="gis-pin-form-input" data-f="title" placeholder="e.g. Blocked drainage canal" />
      </label>
      <label class="gis-pin-form-label">Comment (optional)
        <textarea class="gis-pin-form-input" data-f="comment" placeholder="Add more details about the concern"></textarea>
      </label>
      <div class="gis-pin-form-actions">
        <button type="button" class="btn btn-sm btn-outline" data-gis-cancel>Cancel</button>
        <button type="button" class="btn btn-sm btn-gold" data-gis-save>Submit Report</button>
      </div>
    `;
    formEl.hidden = false;
    positionFloatingEl(formEl, screenX, screenY, container);

    formEl.querySelector("[data-gis-cancel]").addEventListener("click", (e) => {
      e.stopPropagation();
      cancelCommunityReport();
    });
    formEl.querySelector("[data-gis-save]").addEventListener("click", (e) => {
      e.stopPropagation();
      const typeSelect = formEl.querySelector('[data-f="type"]');
      const reportType = typeSelect.value;
      const title = formEl.querySelector('[data-f="title"]').value.trim();
      const comment = formEl.querySelector('[data-f="comment"]').value.trim();
      if (!reportType) {
        if (window.Motion) Motion.reject(typeSelect, "Choose what kind of concern this is.");
        else typeSelect.focus();
        return;
      }
      if (!title) {
        formEl.querySelector('[data-f="title"]').focus();
        return;
      }
      gisAddCommunityReport(point, { reportType, title, comment, reporter: state.pendingReporter });
      cancelCommunityReport();
      renderReports();
      if (typeof renderReportFeed === "function") renderReportFeed();
      if (typeof showToast === "function") showToast("Concern reported — thank you!", gisIcon("pin"));
    });
    formEl.addEventListener("click", (e) => e.stopPropagation());
  }

  // ───────── Drawing engine (shared by building/road/vegetation/construction/hazard) ─────────
  // Derives the four (optionally rotated) corners of the square preview from
  // the two placed corners — or the first corner plus the live hover point —
  // in both local (projected) and lng/lat space. Returns null until there are
  // two corners to work with. centerLocal is the un-rotated box centre, so the
  // rotate handle can pivot around it.
  function computeSquareCorners() {
    if (!isSquareMode() || state.drawPoints.length < 1) return null;
    const secondSrc = state.drawPoints.length >= 2 ? state.drawPoints[1] : state.squareHover;
    if (!secondSrc) return null;
    const [ax, ay] = project(...state.drawPoints[0]);
    const [bx, by] = project(...secondSrc);
    const cx = (ax + bx) / 2;
    const cy = (ay + by) / 2;
    const box = [
      [ax, ay],
      [bx, ay],
      [bx, by],
      [ax, by],
    ];
    const cos = Math.cos(state.squareRotation);
    const sin = Math.sin(state.squareRotation);
    const rot = ([x, y]) => {
      const dx = x - cx;
      const dy = y - cy;
      return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
    };
    const localCorners = box.map(rot);
    const lnglatCorners = localCorners.map((p) => project.invert(p));
    const topMidUnrot = [(ax + bx) / 2, Math.min(ay, by)];
    return {
      localCorners,
      lnglatCorners,
      centerLocal: [cx, cy],
      topEdgeMid: rot(topMidUnrot),
      handlePos: rot([topMidUnrot[0], topMidUnrot[1] - 26 / state.zoom]),
    };
  }

  function gisSvgEl(tag, attrs) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }

  // A freeform outline can be spun too, the same way a square can. Where the
  // square keeps its rotation as an angle applied to two stored corners, a
  // freeform shape has no such canonical form — so rotating it moves the points
  // themselves, around the centre of their own bounding box. The pivot is the
  // box centre rather than the centroid so the shape turns about the middle of
  // where it LOOKS like it is, which is what a hand expects to happen.
  //
  // Returns the pivot and where the handle sits — above the shape, as on the
  // square, at a constant distance on screen.
  function freeformRotateGeom() {
    if (isSquareMode() || state.drawPoints.length < 3) return null;
    const pts = state.drawPoints.map(([lng, lat]) => project(lng, lat));
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const center = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const topMid = [center[0], Math.min(...ys)];
    return { center, topMid, handlePos: [topMid[0], topMid[1] - 26 / state.zoom] };
  }

  // The rotate handle itself — one builder for both shapes, so the square and a
  // freeform outline offer the identical grip in the identical place.
  function appendRotateHandle(stemFrom, handleAt, onGrab) {
    const [tx, ty] = stemFrom;
    const [hx, hy] = handleAt;
    const s = 13 / state.zoom / 24;
    const handle = gisSvgEl("g", { class: "gis-draw-rotate-handle" });
    handle.innerHTML =
      `<line x1="${tx}" y1="${ty}" x2="${hx}" y2="${hy}" class="gis-draw-rotate-stem"/>` +
      `<circle cx="${hx}" cy="${hy}" r="${9 / state.zoom}" class="gis-draw-rotate-handle-bg"/>` +
      `<g transform="translate(${hx} ${hy}) scale(${s}) translate(-12 -12)" class="gis-draw-rotate-handle-icon">${GIS_ICON_PATHS.rotate}</g>`;
    handle.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return; // right-drag should still pan
      e.stopPropagation();
      e.preventDefault();
      onGrab();
      suppressClickAdd = true;
    });
    drawPreviewLayer.appendChild(handle);
  }

  // Renders the square/rectangle preview: the (rotated) outline, a dot at each
  // corner, a meter label on each edge, and — once both corners are down — a
  // rotate handle above the shape that the user drags to spin it before Finish.
  function renderSquarePreview() {
    if (state.drawPoints.length === 1 && !state.squareHover) {
      const [x, y] = project(...state.drawPoints[0]);
      drawPreviewLayer.appendChild(
        gisSvgEl("circle", { cx: x, cy: y, r: 3 / state.zoom, class: "gis-draw-preview-vertex" }),
      );
      return;
    }
    const sq = computeSquareCorners();
    if (!sq) return;
    const { localCorners, lnglatCorners } = sq;
    const placed = state.drawPoints.length >= 2; // both corners locked in

    const d = "M" + localCorners.map((p) => p.join(",")).join("L") + "Z";
    const boxPath = gisSvgEl("path", { d, class: "gis-draw-preview-shape" });
    // Once placed, hold-and-drag inside the box moves the whole square.
    if (placed) {
      boxPath.classList.add("gis-draw-shape-movable");
      boxPath.addEventListener("mousedown", startShapeMove);
    }
    drawPreviewLayer.appendChild(boxPath);

    localCorners.forEach(([x, y], i) => {
      const dot = gisSvgEl("circle", {
        cx: x,
        cy: y,
        r: (placed ? 5 : 3) / state.zoom,
        class: "gis-draw-preview-vertex" + (placed ? " gis-draw-point-draggable" : ""),
      });
      // Corners stay editable after placement: dragging one resizes the box
      // while its diagonal opposite stays pinned (rotation is preserved).
      if (placed) {
        dot.addEventListener("mousedown", (e) => {
          if (e.button !== 0) return; // right-drag should still pan
          e.stopPropagation();
          e.preventDefault();
          squareCornerDrag = { anchorLocal: localCorners[(i + 2) % 4] };
          suppressClickAdd = true;
        });
      }
      drawPreviewLayer.appendChild(dot);
    });

    for (let i = 0; i < 4; i++) {
      const a = i;
      const b = (i + 1) % 4;
      const meters = gisHaversineMeters(lnglatCorners[a], lnglatCorners[b]);
      const label = gisSvgEl("text", {
        x: (localCorners[a][0] + localCorners[b][0]) / 2,
        y: (localCorners[a][1] + localCorners[b][1]) / 2 - 6 / state.zoom,
        "font-size": 16 / state.zoom,
        class: "gis-draw-segment-label",
      });
      label.textContent = gisFormatDistance(meters);
      drawPreviewLayer.appendChild(label);
    }

    // Rotate handle only after the box is locked in (two real corners).
    if (state.drawPoints.length >= 2) {
      appendRotateHandle(sq.topEdgeMid, sq.handlePos, () => {
        rotatingSquare = true;
      });
    }
  }

  function renderDrawPreview() {
    drawPreviewLayer.innerHTML = "";

    if (state.drawTool === "hazard-ping" && state.pingCenter) {
      const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      circle.setAttribute("cx", state.pingCenter.localX);
      circle.setAttribute("cy", state.pingCenter.localY);
      circle.setAttribute("r", state.pingRadius);
      circle.setAttribute("class", "gis-draw-preview-ping");
      drawPreviewLayer.appendChild(circle);

      const center = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      center.setAttribute("cx", state.pingCenter.localX);
      center.setAttribute("cy", state.pingCenter.localY);
      center.setAttribute("r", 3 / state.zoom);
      center.setAttribute("class", "gis-draw-preview-vertex");
      drawPreviewLayer.appendChild(center);
      return;
    }

    if (isSquareMode() && state.drawPoints.length >= 1) {
      renderSquarePreview();
      return;
    }

    if (!state.drawTool || state.drawPoints.length === 0) return;

    const pts = state.drawPoints.map(([lng, lat]) => project(lng, lat));
    const isLine = state.drawTool === "road" || state.drawTool === "measure";
    const isPolygon = !isLine;
    const pathData =
      "M" + pts.map((p) => p.join(",")).join("L") + (isPolygon && pts.length > 2 ? "Z" : "");

    const previewPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
    previewPath.setAttribute("d", pathData);
    // A road (or measurement) is a line, not an area — SVG fills any path
    // (even an open one) by implicitly connecting the last point back to the
    // first, so without this the in-progress preview shows a bogus
    // filled-in shape. The cut tool gets its own (red) style so it reads as
    // "remove" rather than "add".
    let previewCls = isPolygon ? "gis-draw-preview-shape" : "gis-draw-preview-line";
    if (state.drawTool === "vegetation-cut") previewCls = "gis-draw-preview-cut";
    else if (state.drawTool === "measure") previewCls = "gis-draw-preview-measure";
    previewPath.setAttribute("class", previewCls);
    // Once a polygon has actually closed into a shape, its interior becomes a
    // grab surface: hold and drag anywhere inside to move the whole shape. A
    // clean click inside (no movement) still adds a vertex as before.
    if (isPolygon && pts.length > 2) {
      previewPath.classList.add("gis-draw-shape-movable");
      previewPath.addEventListener("mousedown", startShapeMove);
    }
    drawPreviewLayer.appendChild(previewPath);

    pts.forEach((p, i) => {
      const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      dot.setAttribute("cx", p[0]);
      dot.setAttribute("cy", p[1]);
      // Divide by the current zoom so the dot stays a small, constant size on
      // screen regardless of how far zoomed in the map is (otherwise a fixed
      // radius in local map units balloons into a giant circle at high zoom).
      // Slightly bigger than a plain marker since it's a drag/click target.
      dot.setAttribute("r", 5 / state.zoom);
      dot.setAttribute("class", "gis-draw-preview-vertex gis-draw-point-draggable");
      // Every placed point can be dragged to a new spot, or clicked in place
      // (no movement) to delete it — resolved on mouseup by pointDragMoved.
      dot.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return; // right-drag should still pan
        e.stopPropagation(); // don't start a pan or reach the svg's click
        e.preventDefault();
        pointDragIndex = i;
        pointDragMoved = false;
        gestureStart = { x: e.clientX, y: e.clientY };
        suppressClickAdd = true;
      });
      drawPreviewLayer.appendChild(dot);
    });

    // Live dimensions — every drawn edge gets a meter label at its midpoint
    // (polygons also preview the closing edge once it exists). Font size is
    // divided by zoom, like the vertex dots, to stay constant on screen.
    const segments = [];
    for (let i = 1; i < pts.length; i++) segments.push([i - 1, i]);
    if (isPolygon && pts.length > 2) segments.push([pts.length - 1, 0]);
    segments.forEach(([a, b]) => {
      const meters = gisHaversineMeters(state.drawPoints[a], state.drawPoints[b]);
      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      label.setAttribute("x", (pts[a][0] + pts[b][0]) / 2);
      label.setAttribute("y", (pts[a][1] + pts[b][1]) / 2 - 6 / state.zoom);
      label.setAttribute("font-size", 16 / state.zoom);
      label.setAttribute("class", "gis-draw-segment-label");
      label.textContent = gisFormatDistance(meters);
      drawPreviewLayer.appendChild(label);
    });

    if (state.drawTool === "measure" && pts.length) {
      const last = pts[pts.length - 1];
      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      label.setAttribute("x", last[0] + 10 / state.zoom);
      label.setAttribute("y", last[1] - 10 / state.zoom);
      // Divide by zoom (same reasoning as the vertex dots) so the label
      // stays a large, constant, legible size on screen at any zoom level.
      label.setAttribute("font-size", 26 / state.zoom);
      label.setAttribute("class", "gis-draw-measure-label");
      label.textContent = gisFormatDistance(gisMeasureDistance(state.drawPoints));
      drawPreviewLayer.appendChild(label);
    }

    // A closed freeform outline gets the same rotate handle the square has, so
    // a traced building can be squared up to the road without re-drawing it.
    // Areas only — a road or a measurement has no orientation to speak of.
    if (isPolygon && state.drawTool !== "measure") {
      const rot = freeformRotateGeom();
      if (rot) {
        appendRotateHandle(rot.topMid, rot.handlePos, () => {
          freeformRotate = {
            center: rot.center,
            origPoints: state.drawPoints.map((p) => p.slice()),
            startAngle: null, // set on the first move, so a grab alone turns nothing
          };
        });
      }
    }
  }

  // Sums great-circle distance across consecutive lng/lat points.
  function gisMeasureDistance(points) {
    let total = 0;
    for (let i = 1; i < points.length; i++) total += gisHaversineMeters(points[i - 1], points[i]);
    return total;
  }

  function updateDrawUI() {
    updateMeasureUI();
    if (!editable) return;
    drawPanelEl.querySelectorAll("[data-gis-draw-tool]").forEach((btn) => {
      const subtype = btn.getAttribute("data-gis-draw-subtype") || null;
      btn.classList.toggle(
        "active",
        btn.getAttribute("data-gis-draw-tool") === state.drawTool && subtype === state.drawSubtype,
      );
    });
    // Element rows: highlight the one whose types panel is open, and the one
    // holding the armed tool.
    drawPanelEl.querySelectorAll("[data-gis-draw-group]").forEach((btn) => {
      const group = btn.getAttribute("data-gis-draw-group");
      btn.classList.toggle("open", openTypesGroup === group);
      btn.classList.toggle("armed", state.drawTool === group);
    });
    // Measuring is run from its own toolbar button (and Esc), not from the dock:
    // it has nothing to Finish or save, so the dock's Finish/Cancel, Deselect
    // and hint box all leave it alone.
    const editTool = state.drawTool && state.drawTool !== "measure" ? state.drawTool : null;
    // A square is finishable once its two corners are down; freeform shapes use
    // their per-tool minimum vertex count.
    const min = isSquareMode() ? 2 : editTool ? MIN_POINTS[editTool] : Infinity;
    drawFinishBtn.hidden = !(editTool && state.drawPoints.length >= min);
    drawCancelBtn.hidden = !(editTool && (state.drawPoints.length > 0 || state.pingCenter));
    // The Finish/Cancel box only shows while it has something to offer.
    actionsPanelEl.hidden = drawFinishBtn.hidden && drawCancelBtn.hidden;
    deselectBtn.hidden = !editTool;
    drawHintEl.hidden = !editTool;
    drawHintEl.textContent = !editTool
      ? ""
      : isSquareMode()
        ? DRAW_HINTS.square
        : editTool === "building-move" && state.moveBuildingId !== null
          ? DRAW_HINTS["building-move-picked"]
          : DRAW_HINTS[editTool] || "";
    // The dock belongs to Edit Mode, but a tool can be armed without it now
    // (Mark Hazard, on the map's own control row). In that case the dock still
    // has to appear — it is where the two-click instruction and the Cancel
    // button live — while "Add to Map" itself, the whole drawing toolkit,
    // stays closed: nothing out here asked for it.
    drawPanelEl.hidden = !state.editMode && !editTool;
    drawMainPanelEl.hidden = !state.editMode;
    if (markHazardBtn) {
      const marking = state.drawTool === "hazard-ping";
      // Edit Mode's dock offers the same ping, with its type list. Two buttons
      // for one job, side by side, is the confusion this is meant to remove.
      markHazardBtn.hidden = state.editMode;
      markHazardBtn.classList.toggle("active", marking);
      markHazardBtn.setAttribute("aria-pressed", marking ? "true" : "false");
    }
  }

  // Everything measuring shows, on every embed that can measure — editable or
  // not, Edit Mode on or off: the toolbar button's pressed state, the running
  // distance chips and the hint pill.
  function updateMeasureUI() {
    const measuring = state.drawTool === "measure";
    if (measureBtn) {
      measureBtn.classList.toggle("active", measuring);
      measureBtn.setAttribute("aria-pressed", measuring ? "true" : "false");
    }
    // Running distance chips sit above the legend (bottom-left) so they never
    // crowd the Add to Map dock; the offset tracks the legend's live height.
    const showChips = measuring && state.drawPoints.length > 1;
    measureReadoutEl.hidden = !showChips;
    if (showChips) {
      const parts = gisFormatDistanceParts(gisMeasureDistance(state.drawPoints));
      measureReadoutEl.innerHTML = parts.map((p) => `<span class="gis-measure-chip">${p}</span>`).join("");
      const legendH = legendEl ? legendEl.offsetHeight : 0;
      measureReadoutEl.style.bottom = `${legendH ? legendH + 18 : 10}px`;
    }
    container.classList.toggle("gis-drawing", !!state.drawTool);
    refreshMapHint();
  }

  function addDrawVertex(evt) {
    // The move tool never places points from the map: its outline comes from
    // the building that was picked up, and a stray click on open ground would
    // otherwise graft a spike onto it.
    if (state.drawTool === "building-move") return;

    const svgPoint = gisScreenToSvg(svg, evt.clientX, evt.clientY);
    const [lng, lat] = project.invert(svgPoint);

    // Hazard ping is a two-click placement: first click sets the center and
    // starts sizing (tracked via mousemove below), second click locks in the
    // radius and opens the tag form.
    if (state.drawTool === "hazard-ping") {
      if (!state.pingCenter) {
        const [localX, localY] = project(lng, lat);
        state.pingCenter = { lng, lat, localX, localY };
        state.pingRadius = 0;
        renderDrawPreview();
        updateDrawUI();
      } else {
        const svgRect = svg.getBoundingClientRect();
        const finalRadius = Math.max(state.pingRadius, 15);
        const centerPoint = [state.pingCenter.lng, state.pingCenter.lat];
        state.pingCenter = null;
        renderDrawPreview();
        updateDrawUI();
        showHazardForm(null, null, evt.clientX - svgRect.left, evt.clientY - svgRect.top, {
          point: centerPoint,
          radius: finalRadius,
        });
      }
      return;
    }

    // Accident ping is a simple single-click placement — no area to size.
    if (state.drawTool === "accident-ping") {
      const svgRect = svg.getBoundingClientRect();
      showAccidentForm(null, null, evt.clientX - svgRect.left, evt.clientY - svgRect.top, [lng, lat]);
      return;
    }

    // Square mode is a two-click box: first click sets a corner, second sets
    // the opposite one. After that the shape is complete (rotate + Finish), so
    // further map clicks are ignored.
    if (isSquareMode()) {
      if (state.drawPoints.length >= 2) return;
      state.drawPoints.push([lng, lat]);
      if (state.drawPoints.length === 2) state.squareHover = null;
      renderDrawPreview();
      updateDrawUI();
      return;
    }

    state.drawPoints.push([lng, lat]);
    renderDrawPreview();
    updateDrawUI();
  }

  // While placing a square, the still-unplaced opposite corner tracks the
  // cursor so the box previews live between the two clicks.
  function updateSquareHover(evt) {
    if (!isSquareMode() || state.drawPoints.length !== 1) return;
    if (dragging || rotatingSquare || pointDragIndex !== null || squareCornerDrag || shapeDrag) return;
    const [x, y] = gisScreenToSvg(svg, evt.clientX, evt.clientY);
    state.squareHover = project.invert([x, y]);
    renderDrawPreview();
  }

  function updatePingRadius(evt) {
    if (state.drawTool !== "hazard-ping" || !state.pingCenter) return;
    const [x, y] = gisScreenToSvg(svg, evt.clientX, evt.clientY);
    const dx = x - state.pingCenter.localX;
    const dy = y - state.pingCenter.localY;
    state.pingRadius = Math.sqrt(dx * dx + dy * dy);
    renderDrawPreview();
  }

  function cancelDrawing() {
    // Cancelling a move puts the building back where it was — it is still on
    // the map, just hidden, so it only has to be drawn again.
    const wasMoving = state.moveBuildingId !== null;
    state.moveBuildingId = null;
    state.moveBuildingIsCustom = false;
    state.drawPoints = [];
    state.pingCenter = null;
    state.pingRadius = 0;
    state.cutTargetVegId = null;
    state.squareRotation = 0;
    state.squareHover = null;
    if (wasMoving) renderBuildings();
    renderDrawPreview();
    updateDrawUI();
    hideForm();
  }

  // Fully deselects whichever draw/ping tool is active — unlike cancelDrawing()
  // above, which only clears an in-progress shape but leaves the tool armed
  // for another attempt. Wired to the toolbar's Deselect button and Esc.
  function deselectTool() {
    state.drawTool = null;
    state.drawSubtype = null;
    cancelDrawing();
  }

  // The top-left Measure button. Measuring adds nothing to the map, so unlike
  // the dock's tools it needs neither Edit Mode nor an editable embed: it arms
  // the same "measure" draw tool the vertex and drag machinery already handle.
  // Pressing it again (or Esc) stops and clears the line. Arming it replaces
  // whatever dock tool was armed, as picking another tool there does — and
  // cancelDrawing() puts a building held by Move Building back down.
  function toggleMeasure() {
    if (state.drawTool === "measure") {
      deselectTool();
      return;
    }
    if (state.reportMode) cancelCommunityReport();
    state.drawTool = "measure";
    state.drawSubtype = null;
    hidePopup();
    cancelDrawing();
  }

  function finishDrawing() {
    state.drawPoints = [];
    renderDrawPreview();
    updateDrawUI();
  }

  // Converts a point in local/unscaled domain space (as produced by project())
  // into container-relative CSS pixels, accounting for the current pan/zoom
  // transform on the viewport group plus the outer <svg>'s viewBox scaling.
  function localToContainerPixels(localX, localY) {
    const pt = svg.createSVGPoint();
    pt.x = localX;
    pt.y = localY;
    const screenPt = pt.matrixTransform(viewport.getScreenCTM());
    const svgRect = svg.getBoundingClientRect();
    return [screenPt.x - svgRect.left, screenPt.y - svgRect.top];
  }

  function tryFinishShape() {
    if (!state.drawTool || state.drawTool === "hazard-ping" || state.drawTool === "accident-ping") return;
    // A square is defined by two corners plus a rotation; bake it down to a
    // normal four-point ring so the rest of the finish flow (which reads
    // state.drawPoints) treats it exactly like a freeform polygon.
    if (isSquareMode()) {
      const sq = computeSquareCorners();
      if (!sq || state.drawPoints.length < 2) return;
      state.drawPoints = sq.lnglatCorners;
      state.squareRotation = 0;
      state.squareHover = null;
    }
    const min = MIN_POINTS[state.drawTool];
    if (state.drawPoints.length < min) return;

    const [localX, localY] = project(...state.drawPoints[state.drawPoints.length - 1]);
    const [screenX, screenY] = localToContainerPixels(localX, localY);

    if (state.drawTool === "building") {
      const ring = state.drawPoints.concat([state.drawPoints[0]]);
      const id = gisAddCustomBuilding(ring);
      finishDrawing();
      renderBuildings();
      if (state.drawSubtype && state.drawSubtype !== "none") {
        showBuildingTagForm(id, null, screenX, screenY, state.drawSubtype);
      } else if (typeof showToast === "function") {
        // "No Tag" buildings are just an outline — nothing to fill in.
        showToast("Building outline added", gisIcon("building"));
      }
    } else if (state.drawTool === "road") {
      showRoadForm(null, null, screenX, screenY);
    } else if (state.drawTool === "vegetation") {
      showVegetationForm(null, null, screenX, screenY);
    } else if (state.drawTool === "construction") {
      showConstructionForm(null, null, screenX, screenY);
    } else if (state.drawTool === "hazard") {
      showHazardForm(null, null, screenX, screenY);
    } else if (state.drawTool === "vegetation-cut") {
      const ring = state.drawPoints.concat([state.drawPoints[0]]);
      gisAddVegetationCut(state.cutTargetVegId, ring);
      state.cutTargetVegId = null;
      finishDrawing();
      renderVegetation();
      if (typeof showToast === "function") showToast("Vegetation area trimmed", gisIcon("scissors"));
    } else if (state.drawTool === "building-move") {
      const id = state.moveBuildingId;
      const isCustom = state.moveBuildingIsCustom;
      const ring = state.drawPoints.concat([state.drawPoints[0]]);
      gisSetBuildingGeom(id, ring, isCustom);
      const name = gisLoadBuildingTags()[id]?.name;
      releaseMovedBuilding();
      if (typeof logAudit === "function")
        logAudit(
          "MAP_BUILDING_MOVE",
          `Building ${name ? `"${name}" ` : ""}(${id}) moved on the map`,
          "info",
          "map",
        );
      if (typeof showToast === "function") showToast("Building moved", gisIcon("building"));
    } else if (state.drawTool === "measure") {
      // Nothing to save — Finish just ends the measuring session (same as
      // Deselect/Esc), clearing the traced line and its distance label.
      deselectTool();
    }
  }

  // Outside the editable block below: the Mark Hazard button on the map's own
  // control row arms a tool without Edit Mode, and it is wired up out there.
  function armTool(tool, subtype) {
    const sameSelection = state.drawTool === tool && state.drawSubtype === subtype;
    state.drawTool = sameSelection ? null : tool;
    state.drawSubtype = sameSelection ? null : subtype;
    // Switching tools while holding a building puts it back down — it is only
    // hidden while the move tool has it, and leaving it hidden would look
    // exactly like having deleted it.
    const wasMoving = state.moveBuildingId !== null;
    state.moveBuildingId = null;
    state.moveBuildingIsCustom = false;
    state.drawPoints = [];
    state.squareRotation = 0;
    state.squareHover = null;
    if (wasMoving) renderBuildings();
    renderDrawPreview();
    updateDrawUI();
    hidePopup();
    hideForm();
  }

  if (editable) {
    // Clicking an element opens its types in a companion panel to the LEFT
    // of "Add to Map" (re-populated per element); picking a type there is
    // what arms the draw tool.
    function openTypesPanel(group) {
      const g = drawGroups.find((x) => x.tool === group);
      if (!g || !g.types) return;
      openTypesGroup = group;
      typesTitleEl.innerHTML = `${gisIcon(g.icon)} ${g.label}`;
      typesListEl.innerHTML = Object.entries(g.types)
        .map(
          ([key, m]) =>
            `<button type="button" class="gis-draw-type-btn" data-gis-draw-tool="${g.tool}" data-gis-draw-subtype="${key}">${m.icon ? gisIcon(m.icon) : ""} ${m.label}</button>`,
        )
        .join("");
      // Area tools offer a shape option (freeform outline vs a rotatable box)
      // in a companion panel stacked directly above this one; lines and point
      // pings can't be traced as a box, so the panel hides for them.
      const showShapePanel = SQUARE_TOOLS.has(g.tool);
      shapePanelEl
        .querySelectorAll("[data-gis-shape]")
        .forEach((b) => b.classList.toggle("active", b.getAttribute("data-gis-shape") === state.drawShape));
      // Re-toggle hidden even when already open so the fold-up animation
      // replays when switching between elements.
      typesPanelEl.hidden = true;
      shapePanelEl.hidden = true;
      void typesPanelEl.offsetWidth;
      typesPanelEl.hidden = false;
      shapePanelEl.hidden = !showShapePanel;
      updateDrawUI();
    }
    function closeTypesPanel() {
      openTypesGroup = null;
      typesPanelEl.hidden = true;
      shapePanelEl.hidden = true;
      typesListEl.innerHTML = "";
      updateDrawUI();
    }

    drawPanelEl.querySelectorAll("[data-gis-draw-group]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const group = btn.getAttribute("data-gis-draw-group");
        if (openTypesGroup === group) closeTypesPanel();
        else openTypesPanel(group);
      });
    });
    // Type buttons are re-rendered per element — delegate their clicks.
    typesListEl.addEventListener("click", (evt) => {
      const btn = evt.target.closest("[data-gis-draw-tool]");
      if (!btn) return;
      armTool(btn.getAttribute("data-gis-draw-tool"), btn.getAttribute("data-gis-draw-subtype") || null);
    });
    // Shape option (Freeform/Square): picking one just switches the trace mode
    // and resets any half-drawn shape — the tool stays armed (or unarmed).
    shapePanelEl.addEventListener("click", (evt) => {
      const shapeBtn = evt.target.closest("[data-gis-shape]");
      if (!shapeBtn) return;
      state.drawShape = shapeBtn.getAttribute("data-gis-shape");
      shapePanelEl
        .querySelectorAll("[data-gis-shape]")
        .forEach((b) => b.classList.toggle("active", b === shapeBtn));
      cancelDrawing();
    });
    // Static tools without types (Measure Distance).
    drawPanelEl.querySelectorAll(".gis-draw-main-panel [data-gis-draw-tool]").forEach((btn) => {
      btn.addEventListener("click", () => {
        armTool(btn.getAttribute("data-gis-draw-tool"), null);
      });
    });
    drawFinishBtn.addEventListener("click", tryFinishShape);
    drawCancelBtn.addEventListener("click", cancelDrawing);
    deselectBtn.addEventListener("click", deselectTool);
  }

  document.addEventListener("keydown", (evt) => {
    // Map shortcuts: Ctrl+E toggles Edit Mode, Ctrl+R resets the view
    // (suppressed while typing so form fields keep their native behavior).
    if ((evt.ctrlKey || evt.metaKey) && !evt.shiftKey && !evt.altKey) {
      const typing =
        /^(INPUT|TEXTAREA|SELECT)$/.test(evt.target.tagName) || evt.target.isContentEditable;
      const key = evt.key.toLowerCase();
      if (!typing && key === "e" && editable && editToggleBtn) {
        evt.preventDefault();
        editToggleBtn.click();
        return;
      }
      if (!typing && key === "r") {
        evt.preventDefault();
        resetView();
        return;
      }
    }
    if (evt.key === "Escape" && state.reportMode) {
      cancelCommunityReport();
      return;
    }
    if (evt.key === "Escape" && expandedCardOpen()) {
      hidePopup();
      return;
    }
    if (evt.key === "Escape" && state.groupSelect) {
      exitGroupSelect();
      return;
    }
    if (!state.drawTool) return;
    if (evt.key === "Escape") deselectTool();
    else if (evt.key === "Enter") tryFinishShape();
  });

  // Zooms while keeping the point (anchorX, anchorY) — in the outer <svg>'s
  // fixed 0..1000 viewBox space — visually stationary on screen. Without
  // this, scaling the inner group always grows from its origin (0,0),
  // flinging the content toward the top-left corner at higher zoom.
  function zoomAt(newZoomRaw, anchorX, anchorY) {
    const newZoom = Math.min(Math.max(newZoomRaw, minZoom), maxZoom);
    const localX = (anchorX - state.panX) / state.zoom;
    const localY = (anchorY - state.panY) / state.zoom;
    state.panX = anchorX - newZoom * localX;
    state.panY = anchorY - newZoom * localY;
    state.zoom = newZoom;
    applyTransform();
    renderScreenScaledMarkers();
  }

  function screenToViewBox(clientX, clientY) {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return [p.x, p.y];
  }

  // ── Zoom controls ──
  container.querySelectorAll("[data-gis-zoom]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.getAttribute("data-gis-zoom");
      if (action === "in") zoomAt(state.zoom * 1.3, 500, 500);
      else if (action === "out") zoomAt(state.zoom / 1.3, 500, 500);
      else resetView();
    });
  });

  // Dims legend entries for whichever layers are currently switched off, so
  // the legend (rendered by the host page, immediately after the map
  // container) always matches what's actually visible. No-op if the host
  // page doesn't have a `.gis-legend` there.
  function updateLegendDimStates() {
    if (!legendEl) return;
    const layerState = {
      buildings: state.showBuildings,
      vegetation: state.showVegetation,
      water: state.showWater,
      roads: state.showRoads,
      hazard: state.showHazard,
      construction: state.showConstruction,
      accidents: state.showAccidents,
      reports: state.showReports,
    };
    legendEl.querySelectorAll("[data-legend-layer]").forEach((el) => {
      el.classList.toggle("gis-legend-dim", layerState[el.getAttribute("data-legend-layer")] === false);
    });
  }

  // ── Layer toggles ──
  buildingsToggleBtn.addEventListener("click", () => {
    state.showBuildings = !state.showBuildings;
    buildingsToggleBtn.classList.toggle("active", state.showBuildings);
    renderBuildings();
    updateLegendDimStates();
  });
  roadsToggleBtn.addEventListener("click", () => {
    state.showRoads = !state.showRoads;
    roadsToggleBtn.classList.toggle("active", state.showRoads);
    renderRoads();
    updateLegendDimStates();
  });
  waterToggleBtn.addEventListener("click", () => {
    state.showWater = !state.showWater;
    waterToggleBtn.classList.toggle("active", state.showWater);
    renderWater();
    updateLegendDimStates();
  });
  vegetationToggleBtn.addEventListener("click", () => {
    state.showVegetation = !state.showVegetation;
    vegetationToggleBtn.classList.toggle("active", state.showVegetation);
    renderVegetation();
    updateLegendDimStates();
  });
  hazardToggleBtn.addEventListener("click", () => {
    state.showHazard = !state.showHazard;
    hazardToggleBtn.classList.toggle("active", state.showHazard);
    renderHazards();
    updateLegendDimStates();
  });
  constructionToggleBtn.addEventListener("click", () => {
    state.showConstruction = !state.showConstruction;
    constructionToggleBtn.classList.toggle("active", state.showConstruction);
    renderConstruction();
    updateLegendDimStates();
  });
  // (Accident toggle retired — accidents are incident report pins now.)
  accidentsToggleBtn?.addEventListener("click", () => {
    state.showAccidents = !state.showAccidents;
    accidentsToggleBtn.classList.toggle("active", state.showAccidents);
    renderAccidents();
    updateLegendDimStates();
  });
  reportsToggleBtn.addEventListener("click", () => {
    state.showReports = !state.showReports;
    reportsToggleBtn.classList.toggle("active", state.showReports);
    renderReports();
    updateLegendDimStates();
  });

  // ── Top-left viewing aids ──
  measureBtn?.addEventListener("click", toggleMeasure);

  // Past the border. The base layers are clipped to the barangay outline — the
  // clip path the Analytics heat map already uses — so a road or a field that
  // straddles the border stops at it, and features lying wholly outside are not
  // drawn at all (renderBuildings, renderVegetationFeature).
  function applyOutsideClip() {
    if (heatmap || !state.showOutside) baseLayersEl.setAttribute("clip-path", `url(#${boundaryClipId})`);
    else baseLayersEl.removeAttribute("clip-path");
  }
  // The label names what a click will DO, so it flips with the state; the
  // button lights up while the non-default "hidden" state is on, the way an
  // active filter does.
  function syncOutsideBtn() {
    if (!outsideBtn) return;
    const label = state.showOutside ? "Hide Outside" : "Show Outside";
    outsideBtn.innerHTML = `${gisIcon(state.showOutside ? "eyeOff" : "toggleEye")}<span class="gis-tool-label">${label}</span>`;
    outsideBtn.setAttribute("aria-label", `${label} the barangay border`);
    outsideBtn.title = state.showOutside
      ? "Hide everything outside the barangay border"
      : "Show the surroundings outside the barangay border again";
    outsideBtn.classList.toggle("active", !state.showOutside);
  }
  outsideBtn?.addEventListener("click", () => {
    state.showOutside = !state.showOutside;
    gisWriteShowOutside(state.showOutside);
    syncOutsideBtn();
    applyOutsideClip();
    renderBuildings();
    renderVegetation();
  });
  syncOutsideBtn();
  applyOutsideClip();

  function renderWater() {
    waterLayer.innerHTML = "";
    if (!waterGeojson || !state.showWater) return;

    waterGeojson.features.forEach((feature) => {
      if (!featureInHomeExtent(feature)) return;
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", gisGeometryToPath(feature.geometry, project));
      const isLine = feature.geometry.type === "LineString" || feature.geometry.type === "MultiLineString";
      path.setAttribute("class", isLine ? "gis-water-line" : "gis-water-poly");
      waterLayer.appendChild(path);
    });
  }

  // ── Household search — looks up tagged buildings by name and pans/zooms
  // the map to center on a match. Available on every embed, since it's a
  // navigation aid rather than an editing capability. ──
  function flyToHousehold(rawId) {
    const feature = allBuildingFeatures().find((f) => String(f.properties.id) === String(rawId));
    if (!feature) return;
    const ring = feature.geometry.coordinates[0];
    const lngs = ring.map((p) => p[0]);
    const lats = ring.map((p) => p[1]);
    const centerLng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
    const centerLat = (Math.min(...lats) + Math.max(...lats)) / 2;
    const [localX, localY] = project(centerLng, centerLat);
    state.zoom = Math.min(Math.max(state.zoom, 10), maxZoom);
    state.panX = 500 - state.zoom * localX;
    state.panY = 500 - state.zoom * localY;
    applyTransform();
    renderScreenScaledMarkers();
    const [screenX, screenY] = localToContainerPixels(localX, localY);
    showInfoPopup(buildingInfoHtml(feature.properties.id), screenX, screenY);
  }

  // Pans/zooms to a community report pin and opens its hover card — used by
  // the MIS GIS page's "Recent Community Reports" feed.
  // ── Eased camera move ──────────────────────────────────────────────────────
  // Jumping straight to a pin loses the reader: they get a new view with no
  // sense of where it came from. Tweening zoom and pan together over ~650ms
  // keeps that continuity. Ease-in-out (slow at both ends, quick through the
  // middle) is what reads as a camera move rather than a scroll.
  let viewAnimFrame = null;

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function animateView(target, duration, onDone) {
    // A second fly-to while one is running must take over, not fight it.
    if (viewAnimFrame) cancelAnimationFrame(viewAnimFrame);
    const from = { zoom: state.zoom, panX: state.panX, panY: state.panY };
    const dur = duration || 650;
    const start = performance.now();

    // Nothing to travel — skip the frame loop entirely.
    if (
      Math.abs(target.zoom - from.zoom) < 0.001 &&
      Math.abs(target.panX - from.panX) < 0.5 &&
      Math.abs(target.panY - from.panY) < 0.5
    ) {
      if (onDone) onDone();
      return;
    }

    function step(now) {
      const t = Math.min(1, (now - start) / dur);
      const e = easeInOutCubic(t);
      state.zoom = from.zoom + (target.zoom - from.zoom) * e;
      state.panX = from.panX + (target.panX - from.panX) * e;
      state.panY = from.panY + (target.panY - from.panY) * e;
      applyTransform();
      renderScreenScaledMarkers();
      if (t < 1) {
        viewAnimFrame = requestAnimationFrame(step);
      } else {
        viewAnimFrame = null;
        if (onDone) onDone();
      }
    }
    viewAnimFrame = requestAnimationFrame(step);
  }

  function flyToReport(rawId) {
    const record = gisAllCommunityReports().find((r) => String(r.id) === String(rawId));
    if (!record) return false;
    return flyToRecord(record);
  }

  // The Blotter's "View on Map" entry point. Beyond flying the camera it makes
  // sure the pin is actually on screen to land on: the reports layer is
  // switched back on if it was off, and the pin is marked as focused so
  // renderReports() draws it (even when resolved) with a highlight ring.
  // Returns false when no such report is in the store — the caller can then
  // re-sync from the API and try again.
  function focusReport(rawId) {
    const record = gisAllCommunityReports().find((r) => String(r.id) === String(rawId));
    if (!record) return false;
    if (!state.showReports) {
      state.showReports = true;
      if (reportsToggleBtn) reportsToggleBtn.classList.add("active");
      updateLegendDimStates();
    }
    state.focusReportId = String(record.id);
    renderReports();
    return flyToRecord(record);
  }

  // Drops the highlight — the next plain render puts the map back to normal.
  function clearReportFocus() {
    if (state.focusReportId == null) return;
    state.focusReportId = null;
    renderReports();
  }

  // Same move, addressed by the human case number ("INC-2026-005") rather than
  // the internal id — that is what the AI briefing lists, and what staff read.
  function flyToCaseNo(caseNo) {
    const want = String(caseNo || "").trim().toUpperCase();
    if (!want) return false;
    const record = gisAllCommunityReports().find(
      (r) => String(r.caseNo || "").trim().toUpperCase() === want
    );
    if (!record) return false;
    return flyToRecord(record);
  }

  function flyToRecord(record) {
    // A report filed without coordinates would project to NaN and blank the
    // whole viewport's transform — refuse the move instead.
    const lng = Number(record.point && record.point[0]);
    const lat = Number(record.point && record.point[1]);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false;
    const [localX, localY] = project(lng, lat);
    // Zoom in to at least a street-level view. Reading Math.max off the
    // current zoom alone meant arriving from a zoomed-out map left the pin a
    // dot in a field of roofs — 10 is the floor, not the target.
    const zoom = Math.min(Math.max(state.zoom, 10), maxZoom);
    // Close any card from a previous fly-to: leaving it pinned to its old
    // screen position while the map slides is worse than showing nothing.
    hidePopup();
    animateView(
      { zoom, panX: 500 - zoom * localX, panY: 500 - zoom * localY },
      650,
      () => {
        // The card is placed from container pixels, so it can only be
        // positioned once the camera has actually stopped.
        const [screenX, screenY] = localToContainerPixels(localX, localY);
        openReportHoverCard(record, screenX, screenY);
      }
    );
    return true;
  }

  // The AI briefing's hazard watch: fly to a zone, framed so the whole circle
  // is in view (its diameter ~60% of the map's shorter side), with the hazard
  // layer switched back on if it was off, the circle pulsed, and its hover card
  // opened once the camera stops. False when no such zone is plotted.
  let hazardFocusTimer = null;
  function flyToHazard(rawId) {
    const feature = gisAllHazardFeatures().find((f) => String(f.properties.id) === String(rawId));
    const lng = Number(feature?.geometry?.coordinates?.[0]);
    const lat = Number(feature?.geometry?.coordinates?.[1]);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false;
    if (!state.showHazard) {
      state.showHazard = true;
      hazardToggleBtn?.classList.add("active");
      updateLegendDimStates();
    }
    const [localX, localY] = project(lng, lat);
    const radius = feature.properties.radius || GIS_HAZARD_PING_RADIUS;
    const zoom = Math.min(Math.max(300 / radius, minZoom), maxZoom);
    hidePopup();
    clearTimeout(hazardFocusTimer);
    state.focusHazardId = String(feature.properties.id);
    renderHazards();
    animateView({ zoom, panX: 500 - zoom * localX, panY: 500 - zoom * localY }, 650, () => {
      const [screenX, screenY] = localToContainerPixels(localX, localY);
      showInfoPopup(hazardInfoHtml(feature.properties), screenX, screenY);
      hazardFocusTimer = setTimeout(() => {
        state.focusHazardId = null;
        renderHazards();
      }, 3200);
    });
    return true;
  }

  // ...and to a building inside it: the search's flyToHousehold, but eased, and
  // outlined for a moment so it stands out from its neighbours. When it is one
  // of a group-tagged set — a household or a school spread over several
  // footprints — it is the WHOLE group: the camera frames every member and
  // every member is outlined, because the thing named on the card is the
  // group, not whichever footprint happened to fall inside the zone. False
  // when the building is no longer on the map.
  let buildingFocusTimer = null;
  let buildingFocusPaths = [];
  function clearBuildingFocus() {
    clearTimeout(buildingFocusTimer);
    buildingFocusPaths.forEach((p) => p.classList.remove("gis-building-focus"));
    buildingFocusPaths = [];
  }
  function focusBuilding(rawId) {
    const id = String(rawId);
    const features = allBuildingFeatures();
    const feature = features.find((f) => String(f.properties.id) === id);
    const ring = feature?.geometry?.coordinates?.[0];
    if (!Array.isArray(ring) || !ring.length) return false;
    if (!state.showBuildings) {
      state.showBuildings = true;
      buildingsToggleBtn?.classList.add("active");
      renderBuildings();
      updateLegendDimStates();
    }

    // Every footprint sharing this tag's groupId — or just this one.
    const tags = gisLoadBuildingTags();
    const groupId = tags[id]?.groupId;
    const memberIds = new Set(
      groupId ? Object.keys(tags).filter((k) => tags[k]?.groupId === groupId) : [],
    );
    memberIds.add(id);
    const members = features.filter((f) => memberIds.has(String(f.properties.id)));

    // Frame all of them: centred on their joint bounding box, at street level
    // (zoom 10) unless the group is too spread out for that, in which case as
    // close as still shows it whole — its longer side ~60% of the view.
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    members.forEach((f) =>
      (f.geometry?.coordinates?.[0] || []).forEach(([lng, lat]) => {
        const [x, y] = project(lng, lat);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }),
    );
    const span = Math.max(maxX - minX, maxY - minY, 1e-6);
    const zoom = Math.min(Math.max(Math.min(Math.max(state.zoom, 10), 600 / span), minZoom), maxZoom);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    hidePopup();
    clearBuildingFocus();
    animateView({ zoom, panX: 500 - zoom * cx, panY: 500 - zoom * cy }, 650, () => {
      // The card opens just BELOW the outlined buildings, centred under them —
      // or just above them when there is no room below. Opened on the clicked
      // footprint, it covered the very group it had just outlined.
      const [gx, gyTop] = localToContainerPixels(cx, minY);
      const [, gyBottom] = localToContainerPixels(cx, maxY);
      showHoverCard(buildingInfoHtml(id, true), gx, gyBottom);
      wireHouseholdButton();
      const rect = container.getBoundingClientRect();
      const h = popupEl.offsetHeight;
      const gap = 14;
      const top =
        gyBottom + gap + h <= rect.height - 8 || gyTop - gap - h < 8 ? gyBottom + gap : gyTop - gap - h;
      // positionFloatingEl puts the top 10px above the point it is handed.
      positionFloatingEl(popupEl, gx - popupEl.offsetWidth / 2, top + 10, container);
      buildingFocusPaths = [...memberIds].map((m) => buildingPathsById.get(m)).filter(Boolean);
      buildingFocusPaths.forEach((p) => {
        p.classList.add("gis-building-focus");
        // SVG has no z-index: what is painted last is on top. A house hemmed
        // in by its neighbours had their fills drawn over its highlight, so
        // the arrival from Residency landed on a building that looked no
        // different from the ones around it. Moving the path to the end of
        // the layer puts the highlight in front of everything it touches;
        // the next render rebuilds the layer in its normal order anyway.
        p.parentNode.appendChild(p);
      });
      buildingFocusTimer = setTimeout(clearBuildingFocus, 6000);
    });
    return true;
  }

  function renderSearchResults(query) {
    const q = query.trim().toLowerCase();
    if (!q) {
      searchResultsEl.hidden = true;
      searchResultsEl.innerHTML = "";
      return;
    }
    const tags = gisLoadBuildingTags();
    const matches = Object.entries(tags)
      .filter(([, tag]) => tag.name && tag.name.toLowerCase().includes(q))
      .slice(0, 8);
    if (!matches.length) {
      searchResultsEl.innerHTML = `<div class="gis-search-empty">No matching households</div>`;
      searchResultsEl.hidden = false;
      return;
    }
    searchResultsEl.innerHTML = matches
      .map(([id, tag]) => {
        const displayMeta = gisTagDisplayMeta(tag);
        return `<button type="button" class="gis-search-result" data-id="${escapeHtml(id)}">${gisIcon(displayMeta ? displayMeta.icon : "home")} <span>${escapeHtml(tag.name)}</span></button>`;
      })
      .join("");
    searchResultsEl.hidden = false;
  }

  if (searchWrapEl) {
    searchInputEl.addEventListener("input", () => renderSearchResults(searchInputEl.value));
    searchInputEl.addEventListener("focus", () => {
      if (searchInputEl.value) renderSearchResults(searchInputEl.value);
    });
    searchResultsEl.addEventListener("click", (evt) => {
      const btn = evt.target.closest("[data-id]");
      if (!btn) return;
      flyToHousehold(btn.getAttribute("data-id"));
      searchResultsEl.hidden = true;
      searchInputEl.value = "";
    });
    document.addEventListener("click", (evt) => {
      if (!searchWrapEl.contains(evt.target)) searchResultsEl.hidden = true;
    });
  }

  // ── Edit mode toggle — reveals the draw/ping tools as an animated
  // one-column dropdown anchored under the Edit Mode button. Turning edit
  // mode off also closes any open popup/form, since those are the only
  // places edit/delete actions live and shouldn't linger once editing ends.
  // Only wired up at all for editable (MIS) instances — public/resident
  // embeds never get this button in the first place.
  if (editable) {
    editToggleBtn.addEventListener("click", () => {
      state.editMode = !state.editMode;
      editToggleBtn.classList.toggle("active", state.editMode);
      hidePopup();
      hideForm();
      if (!state.editMode) {
        exitGroupSelect();
        // A measurement in progress survives: measuring is not an editing tool,
        // and was never armed from the dock this is closing. Any dock tool is
        // dropped — through cancelDrawing(), so a building held by Move
        // Building is put back rather than left hidden until the next reload.
        if (state.drawTool !== "measure") {
          state.drawTool = null;
          state.drawSubtype = null;
          cancelDrawing();
        }
        openTypesGroup = null;
        typesPanelEl.hidden = true;
        shapePanelEl.hidden = true;
        typesListEl.innerHTML = "";
        renderDrawPreview();
      }
      // Whether the dock shows at all, and whether "Add to Map" inside it is
      // open, is updateDrawUI's call now — a tool can be armed from the map's
      // control row with Edit Mode off, and the dock has to follow that too.
      updateDrawUI();
    });

    // "Mark Hazard" (beside Edit Mode): arms the same two-click hazard
    // ping the dock's Hazard Ping tool arms, with no type picked — the form
    // that opens after the second click asks for the hazard type itself when
    // none was chosen up front. Pressing it again puts the tool away.
    markHazardBtn?.addEventListener("click", () => {
      // Report mode and the ping both want the next map click; whichever was
      // armed last gets it, so the other has to be put down.
      if (state.reportMode) cancelCommunityReport();
      armTool("hazard-ping", null);
    });
  }

  // ── Pan (drag) — disabled only while actively placing vertices ──
  let dragging = false;
  let dragStart = null;
  let dragMoved = false; // did this drag actually move (vs. a stationary click)?
  let pointDragIndex = null; // index of the drawn point being dragged, if any
  let pointDragMoved = false; // moved past the slop, so it's a move — not a delete-click
  let gestureStart = null; // client coords where a point/shape gesture began (for the slop check)
  let squareCornerDrag = null; // { anchorLocal } — resizing the square by a corner
  let shapeDrag = null; // { startLocal, origPoints, moved } — moving a whole formed shape
  let rotatingSquare = false; // dragging the square's rotate handle
  // Dragging a freeform outline's rotate handle. Unlike the square — whose
  // rotation is an angle applied to two stored corners — this turns the points
  // themselves, so it holds the originals and re-derives them from the angle
  // swept since the grab. Re-deriving (rather than accumulating) means a slow
  // drag and a fast one land in exactly the same place.
  let freeformRotate = null; // { center, origPoints, startAngle }
  let suppressClickAdd = false; // set by a drag/rotate/point-move so the trailing click doesn't drop a vertex
  // Mousedown inside a formed shape (freeform polygon or placed square) arms a
  // whole-shape move; it only becomes one once the cursor clears the slop, so
  // a clean click inside still falls through to the svg's click handler.
  function startShapeMove(e) {
    if (e.button !== 0) return; // right-drag should still pan
    e.preventDefault();
    shapeDrag = {
      startLocal: gisScreenToSvg(svg, e.clientX, e.clientY),
      origPoints: state.drawPoints.map((p) => p.slice()),
      moved: false,
    };
    gestureStart = { x: e.clientX, y: e.clientY };
  }
  function startPan(evt) {
    dragging = true;
    dragMoved = false;
    dragStart = { x: evt.clientX, y: evt.clientY, panX: state.panX, panY: state.panY };
  }
  svg.addEventListener("mousedown", (evt) => {
    // Stop the browser starting a text selection — otherwise dragging past
    // the map's edge highlights the surrounding page text.
    evt.preventDefault();
    suppressClickAdd = false;
    // Right-drag always pans, even while drawing or placing a report pin: it
    // never drops a vertex/pin (those are left-click only), so it's a safe
    // way to reposition the map mid-draw.
    if (evt.button === 2) {
      startPan(evt);
      return;
    }
    // Measure is special: left-drag pans too, and a point is only added on a
    // clean click (no movement). Dragging a point's marker is handled by the
    // marker's own mousedown (which stops propagation before reaching here).
    if (state.drawTool === "measure") {
      startPan(evt);
      return;
    }
    // Other draw tools / report mode: left-drag stays disabled so a drag can't
    // end in a click that places a point unintended.
    if (state.drawTool || state.reportMode) return;
    startPan(evt);
  });
  // Suppress the browser context menu across the whole map component (svg, its
  // overlays, and the card padding around them) so a right-drag pan never pops
  // a menu on release — text inputs keep theirs so right-click paste works.
  // Bind to the map card wrapper when the host page provides one, so a release
  // on the card's padding (just outside the svg) is covered too.
  (container.closest(".gis-map-card") || container).addEventListener("contextmenu", (evt) => {
    if (/^(INPUT|TEXTAREA)$/.test(evt.target.tagName) || evt.target.isContentEditable) return;
    evt.preventDefault();
  });
  // Same few-pixels-of-slop rule as panning: within it a gesture still counts
  // as a stationary click (delete a point / add a vertex), beyond it it's a drag.
  const pastSlop = (evt) =>
    gestureStart && (Math.abs(evt.clientX - gestureStart.x) > 3 || Math.abs(evt.clientY - gestureStart.y) > 3);
  window.addEventListener("mousemove", (evt) => {
    // Dragging a drawn point relocates it (live dimensions update as it moves).
    // Until the cursor clears the slop the point stays put, so a wobble-free
    // click leaves it in place for the delete check on mouseup.
    if (pointDragIndex !== null) {
      if (!pointDragMoved && !pastSlop(evt)) return;
      pointDragMoved = true;
      const [x, y] = gisScreenToSvg(svg, evt.clientX, evt.clientY);
      state.drawPoints[pointDragIndex] = project.invert([x, y]);
      renderDrawPreview();
      updateDrawUI();
      return;
    }
    // Dragging a placed square's corner resizes the box: the dragged corner
    // follows the cursor while its diagonal opposite stays pinned. The two
    // are un-rotated about their midpoint (the box centre — invariant under
    // rotation) to recover the axis-aligned pair drawPoints stores.
    if (squareCornerDrag) {
      const [mx, my] = gisScreenToSvg(svg, evt.clientX, evt.clientY);
      const [ax, ay] = squareCornerDrag.anchorLocal;
      const cx = (ax + mx) / 2;
      const cy = (ay + my) / 2;
      const cos = Math.cos(-state.squareRotation);
      const sin = Math.sin(-state.squareRotation);
      const unrot = ([x, y]) => [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos];
      state.drawPoints = [project.invert(unrot([ax, ay])), project.invert(unrot([mx, my]))];
      renderDrawPreview();
      updateDrawUI();
      return;
    }
    // Holding inside a formed shape drags the whole thing: every point gets
    // the same local-space offset from where the hold began.
    if (shapeDrag) {
      if (!shapeDrag.moved && !pastSlop(evt)) return;
      shapeDrag.moved = true;
      const [mx, my] = gisScreenToSvg(svg, evt.clientX, evt.clientY);
      const dx = mx - shapeDrag.startLocal[0];
      const dy = my - shapeDrag.startLocal[1];
      state.drawPoints = shapeDrag.origPoints.map(([lng, lat]) => {
        const [x, y] = project(lng, lat);
        return project.invert([x + dx, y + dy]);
      });
      renderDrawPreview();
      updateDrawUI();
      return;
    }
    // Dragging a freeform outline's rotate handle spins every point around the
    // shape's centre, by however far the cursor has swept since the grab.
    if (freeformRotate) {
      const { center, origPoints } = freeformRotate;
      const [mx, my] = gisScreenToSvg(svg, evt.clientX, evt.clientY);
      const angle = Math.atan2(my - center[1], mx - center[0]);
      if (freeformRotate.startAngle === null) freeformRotate.startAngle = angle;
      const delta = angle - freeformRotate.startAngle;
      const cos = Math.cos(delta);
      const sin = Math.sin(delta);
      state.drawPoints = origPoints.map(([lng, lat]) => {
        const [x, y] = project(lng, lat);
        const dx = x - center[0];
        const dy = y - center[1];
        return project.invert([center[0] + dx * cos - dy * sin, center[1] + dx * sin + dy * cos]);
      });
      renderDrawPreview();
      updateDrawUI();
      return;
    }
    // Dragging the rotate handle spins the square around its centre so the
    // handle keeps pointing at the cursor.
    if (rotatingSquare) {
      const sq = computeSquareCorners();
      if (sq) {
        const [cx, cy] = sq.centerLocal;
        const [mx, my] = gisScreenToSvg(svg, evt.clientX, evt.clientY);
        state.squareRotation = Math.atan2(my - cy, mx - cx) + Math.PI / 2;
        renderDrawPreview();
      }
      return;
    }
    if (!dragging) return;
    const dx = evt.clientX - dragStart.x;
    const dy = evt.clientY - dragStart.y;
    // A few pixels of slop still counts as a click (so the point still lands);
    // beyond that it's a genuine pan and the trailing click must not add one.
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragMoved = true;
    state.panX = dragStart.panX + dx;
    state.panY = dragStart.panY + dy;
    applyTransform();
  });
  window.addEventListener("mouseup", () => {
    if (pointDragIndex !== null) {
      // Released without ever clearing the slop → it was a click on the
      // point, which means "remove this point".
      if (!pointDragMoved) {
        state.drawPoints.splice(pointDragIndex, 1);
        renderDrawPreview();
      }
      pointDragIndex = null;
      gestureStart = null;
      suppressClickAdd = true;
      updateDrawUI();
      return;
    }
    if (squareCornerDrag) {
      squareCornerDrag = null;
      suppressClickAdd = true;
      updateDrawUI();
      return;
    }
    if (shapeDrag) {
      // Only a real move swallows the trailing click — a stationary click
      // inside the shape still falls through and adds a vertex as usual.
      if (shapeDrag.moved) suppressClickAdd = true;
      shapeDrag = null;
      gestureStart = null;
      return;
    }
    if (rotatingSquare) {
      rotatingSquare = false;
      suppressClickAdd = true;
      return;
    }
    if (freeformRotate) {
      freeformRotate = null;
      suppressClickAdd = true;
      updateDrawUI();
      return;
    }
    // A drag that actually moved was a pan, not a point placement.
    if (dragging && dragMoved) suppressClickAdd = true;
    dragging = false;
  });
  window.addEventListener("mousemove", updatePingRadius);
  window.addEventListener("mousemove", updateSquareHover);

  // ── Wheel zoom ──
  svg.addEventListener(
    "wheel",
    (evt) => {
      evt.preventDefault();
      const factor = evt.deltaY < 0 ? 1.15 : 1 / 1.15;
      const [anchorX, anchorY] = screenToViewBox(evt.clientX, evt.clientY);
      zoomAt(state.zoom * factor, anchorX, anchorY);
    },
    { passive: false },
  );

  // ── Touch: one finger pans, two fingers pinch-zoom ──
  //
  // Everything above this point is mouse-only, and a phone browser does not
  // fill the gap. It synthesises mousedown/mouseup/click for a TAP, but never
  // for a drag or a pinch: those it keeps and spends on the page. Measured on
  // a 390px screen, a two-finger spread over the map left the map's own
  // transform byte-for-byte unchanged and took the whole document from scale
  // 1 to scale 5 — the page zoomed, the map did not, and the only way to
  // actually zoom the map was its three toolbar buttons.
  //
  //   one finger  → pan, 1:1 with the finger
  //   two fingers → scale about the midpoint, and follow the midpoint
  //
  // Both are measured in viewBox units, not client pixels, because the square
  // 0..1000 viewBox is letterboxed into the container: on the 322px-wide map
  // of a 390px phone one client pixel is about 3.1 viewBox units, so adding
  // client pixels straight onto state.panX — which is what the mouse path
  // does — would move the map at a third of the speed of the finger.
  //
  // Both are also incremental, re-seeded from the fingers on every frame, so
  // lifting one finger of a pinch, or landing a second mid-drag, changes what
  // the gesture does without the map jumping.
  let touchPan = null; // { x, y } viewBox, { cx, cy } client — last 1-finger position
  let pinch = null; // { dist, x, y } viewBox — last 2-finger spread and midpoint
  let touchMoved = false; // did this gesture move, i.e. is it a drag and not a tap?

  function touchPair(evt) {
    const out = [];
    for (let i = 0; i < evt.touches.length && i < 2; i++)
      out.push(screenToViewBox(evt.touches[i].clientX, evt.touches[i].clientY));
    return out;
  }

  function pinchOf(p) {
    const dx = p[0][0] - p[1][0];
    const dy = p[0][1] - p[1][1];
    return {
      dist: Math.hypot(dx, dy) || 1,
      x: (p[0][0] + p[1][0]) / 2,
      y: (p[0][1] + p[1][1]) / 2,
    };
  }

  function seedTouch(evt) {
    const p = touchPair(evt);
    if (p.length >= 2) {
      pinch = pinchOf(p);
      touchPan = null;
    } else if (p.length === 1) {
      pinch = null;
      touchPan = { x: p[0][0], y: p[0][1], cx: evt.touches[0].clientX, cy: evt.touches[0].clientY };
    } else {
      pinch = null;
      touchPan = null;
    }
  }

  svg.addEventListener(
    "touchstart",
    (evt) => {
      // Deliberately no preventDefault: a tap must keep synthesising its
      // click, which is what drops a report pin, picks an incident's location
      // and adds a vertex while drawing. Only a gesture that MOVES takes the
      // event away from the browser (below).
      touchMoved = false;
      seedTouch(evt);
    },
    { passive: true },
  );

  svg.addEventListener(
    "touchmove",
    (evt) => {
      const p = touchPair(evt);
      if (p.length >= 2) {
        if (!pinch) {
          pinch = pinchOf(p); // a second finger landed mid-drag
          return;
        }
        const now = pinchOf(p);
        const factor = now.dist / pinch.dist || 1;
        // The midpoint's travel pans, its spread zooms. Panning first means
        // zoomAt anchors on where the fingers now are, so the point held
        // between them stays between them.
        state.panX += now.x - pinch.x;
        state.panY += now.y - pinch.y;
        pinch = now;
        touchMoved = true;
        zoomAt(state.zoom * factor, now.x, now.y);
        evt.preventDefault();
        return;
      }
      if (p.length !== 1) return;
      if (!touchPan) {
        seedTouch(evt); // down to one finger after a pinch
        return;
      }
      // At the fitted zoom the map has nowhere to pan to — clampPan would undo
      // the move — so the drag is the page's, and taking it would leave a
      // reader stuck against a 420px map that refuses to scroll. The class is
      // applyTransform's, and css/gis.css tells the browser the same thing
      // through touch-action; this is the half of that decision the handler
      // has to make, because preventDefault would override the CSS.
      if (!svg.classList.contains("gis-svg-pannable")) return;
      const t = evt.touches[0];
      // The same few pixels of slop the mouse path uses, measured in client
      // pixels: within it the gesture is still a tap and the map must not
      // move, or a pin would land a few metres from where it was placed.
      if (!touchMoved && Math.abs(t.clientX - touchPan.cx) <= 3 && Math.abs(t.clientY - touchPan.cy) <= 3) return;
      touchMoved = true;
      state.panX += p[0][0] - touchPan.x;
      state.panY += p[0][1] - touchPan.y;
      touchPan = { x: p[0][0], y: p[0][1], cx: t.clientX, cy: t.clientY };
      applyTransform();
      evt.preventDefault();
    },
    { passive: false },
  );

  svg.addEventListener(
    "touchend",
    (evt) => {
      // A gesture that moved was a pan or a pinch, and must not also place
      // something. Cancelling the default here is what stops the browser
      // synthesising the trailing click — cleaner than the mouse path's
      // suppressClickAdd flag, which depends on a click actually arriving to
      // clear itself and would otherwise swallow the NEXT tap.
      if (touchMoved) evt.preventDefault();
      if (!evt.touches.length) {
        touchMoved = false;
        pinch = null;
        touchPan = null;
      } else seedTouch(evt);
    },
    { passive: false },
  );

  svg.addEventListener(
    "touchcancel",
    () => {
      touchMoved = false;
      pinch = null;
      touchPan = null;
    },
    { passive: true },
  );

  // ── Click on the map background: place a report pin in report mode, place
  // a vertex while drawing, otherwise close popups ──
  svg.addEventListener("click", (evt) => {
    // A pan, point-move, or rotate just happened — swallow the click so it
    // doesn't also drop a vertex, then clear the flag for the next gesture.
    if (suppressClickAdd) {
      suppressClickAdd = false;
      return;
    }
    if (state.pickMode) {
      const svgPoint = gisScreenToSvg(svg, evt.clientX, evt.clientY);
      const [lng, lat] = project.invert(svgPoint);
      state.pickPoint = [lng, lat];
      renderReports();
      if (state.pickCallback) state.pickCallback([lng, lat]);
      return;
    }
    if (state.reportMode) {
      const svgPoint = gisScreenToSvg(svg, evt.clientX, evt.clientY);
      const [lng, lat] = project.invert(svgPoint);
      const svgRect = svg.getBoundingClientRect();
      showCommunityReportForm([lng, lat], evt.clientX - svgRect.left, evt.clientY - svgRect.top);
      return;
    }
    if (state.drawTool) {
      addDrawVertex(evt);
      return;
    }
    hidePopup();
    hideForm();
  });

  function renderAll() {
    renderVegetation();
    renderWater();
    renderHazards();
    renderConstruction();
    renderHeat();
    renderAccidents();
    renderReports();
    renderRoads();
    renderBuildings();
  }

  resetView();
  renderAll();
  // Everything drawn above was already there when the map opened; from here on
  // a pin the map has not seen is a pin someone just placed, and it drops in.
  pinsFirstPass = false;
  updateDrawUI();
  updateLegendDimStates();

  return {
    setTypeFilter(value) {
      state.typeFilter = value || "all";
      renderBuildings();
    },
    setSectorFilter(value) {
      state.sectorFilter = value || "all";
      renderBuildings();
    },
    // "All Layers" means show everything — including any individual layers
    // (Vegetation/Water/Roads/etc.) the user had toggled off, not just the
    // building category filter. Resets every show* flag and their toggle
    // buttons back on and re-renders.
    showAllLayers() {
      state.showBuildings = true;
      state.showRoads = true;
      state.showWater = true;
      state.showVegetation = true;
      state.showHazard = true;
      state.showConstruction = true;
      state.showAccidents = true;
      state.showReports = true;
      [
        buildingsToggleBtn,
        roadsToggleBtn,
        waterToggleBtn,
        vegetationToggleBtn,
        hazardToggleBtn,
        constructionToggleBtn,
        accidentsToggleBtn,
        reportsToggleBtn,
      ].forEach((btn) => btn?.classList.add("active"));
      renderAll();
      updateLegendDimStates();
    },
    // Real counts pulled straight from the same data the map itself renders
    // (OSM + custom features, minus soft-deletes) — for KPI cards or any
    // other summary UI that wants numbers that track what's actually on the
    // map instead of hand-maintained placeholders.
    getStats() {
      const tags = gisLoadBuildingTags();
      // Every case on the blotter. This used to be gisAllAccidentFeatures() —
      // the staff "Accident Ping" layer — which is why the count read zero and
      // could only ever read zero: that ping tool was retired from the draw
      // dock when accidents became ordinary incident reports, so nothing can
      // add to the layer any more, and the markers left on it were deleted.
      // An incident lives in the incident table (/api/incidents); that is what
      // gets counted here.
      const reports = gisAllCommunityReports();
      // Who filed it, read the same way the pin on the map is already coloured
      // and captioned: a report with no account behind it — walked in, phoned
      // in, or filed before accounts existed — counts as the resident's.
      const fromOffice = (r) => ["Admin", "Officer", "Staff"].includes(r.reporterRole || "");
      return {
        // Surrounding-context features (outside the boundary) don't count.
        totalBuildings: allBuildingFeatures().filter(featureInsideBoundary).length,
        taggedHouseholds: Object.values(tags).filter((t) => t?.type === "households").length,
        hazardZones: gisAllHazardFeatures().length,
        incidents: reports.length,
        // Resolved and dismissed cases are closed; everything else is still
        // somebody's job.
        openIncidents: reports.filter((r) => !r.resolved).length,
        constructionAreas: gisAllConstructionFeatures().length,
        vegetationAreas: (vegetationGeojson?.features || []).length + gisCustomVegetationFeatures().length,
        // The ones residents brought in themselves, rather than the office
        // logging a call or a walk-in — which is what the card beside the
        // total has always said it was showing ("Resident-submitted pins").
        communityReports: reports.filter((r) => !fromOffice(r)).length,
        // The retired accident-marker layer, kept here under a name that says
        // what it is so nothing mistakes it for the incident count again.
        accidentMarkers: gisAllAccidentFeatures().length,
      };
    },
    refreshAll: renderAll,
    // Just the buildings — what gisRefreshHouseholds() calls after a resident
    // is connected or disconnected, since nothing else on the map moved.
    refreshBuildings: renderBuildings,
    resetView,
    // ── Report-density heat map (Analytics "Incident Hotspots") ──
    // Narrow the cloud to one report type, or "all". Returns the fresh
    // summary so the caller can relabel its legend in the same breath.
    setHeatType(type) {
      state.heatType = type || "all";
      renderHeat();
      return heatSummary;
    },
    // { total, max, cells } from the last heat render: how many reports the
    // cloud is built from, how many the busiest cell holds, and how many cells
    // are occupied at all.
    getHeatSummary() {
      return Object.assign({}, heatSummary);
    },
    // Community Reports — resident pin drop + feed navigation.
    beginCommunityReport,
    cancelCommunityReport,
    flyToReport,
    // The Blotter's "View on Map" handoff: fly to the pin AND make it visible
    // and highlighted. Returns false if the report isn't in the store yet, so
    // the caller can re-sync and retry.
    focusReport,
    clearReportFocus,
    // Addressed by human case number ("INC-2026-005"): what the AI briefing
    // lists and what staff read. Returns false when no such case is plotted.
    flyToCaseNo,
    // The AI briefing's hazard watch: fly to a zone (by map_feature id) or to a
    // building inside it (by building key — the whole group when it is
    // group-tagged). Both return false when the thing is no longer on the map.
    flyToHazard,
    focusBuilding,
    // Location picker for the "File an Incident" modal's embedded map.
    beginLocationPick,
    endLocationPick,
    // "Use my location": the same pin drop a tap makes, from the browser's own
    // position -- refused, with a reason, when that position is outside the
    // barangay. Resolves { ok, point } or { ok:false, outside?, message }.
    locateAndPin,
    flyToPoint,
  };
}

function gisScreenToSvg(svg, clientX, clientY) {
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const ctm = svg.querySelector(".gis-svg-viewport").getScreenCTM();
  const inverted = pt.matrixTransform(ctm.inverse());
  return [inverted.x, inverted.y];
}

// ════════════════════ GIS BUILDING FILTERS (shared) ════════════════════
// Called by the Building Type / Classification choice dropdowns the engine
// injects into each filter row. A change applies to every map embed on the
// page and keeps every matching dropdown (e.g. section map + preview modal)
// in sync — button label, highlighted option, and active styling.
function gisSyncChoiceDropdowns(kind, value, defaultLabel, meta) {
  document.querySelectorAll(`[data-gis-choice="${kind}"]`).forEach((dd) => {
    dd.querySelector("[data-gis-choice-label]").textContent =
      value === "all" ? defaultLabel : meta[value]?.label || value;
    dd.querySelectorAll(".gis-choice-option").forEach((opt) => {
      opt.classList.toggle("active", opt.getAttribute("data-value") === value);
    });
    dd.classList.toggle("gis-choice-active", value !== "all");
  });
}

function gisApplyTypeFilter(value) {
  Object.values(gisInstances).forEach((inst) => inst.setTypeFilter?.(value));
  gisSyncChoiceDropdowns("type", value, "Building Type", GIS_BUILDING_TYPE_META);
  const label =
    value === "all" ? "Showing all building types" : `Filtered to: ${GIS_BUILDING_TYPE_META[value]?.label || value}`;
  if (typeof showToast === "function") showToast(label, gisIcon("layers"));
}

function gisApplySectorFilter(value) {
  Object.values(gisInstances).forEach((inst) => inst.setSectorFilter?.(value));
  gisSyncChoiceDropdowns("sector", value, "Classification", GIS_HOUSEHOLD_SUBCAT_META);
  const label =
    value === "all"
      ? "Showing all household classifications"
      : `Filtered to: ${GIS_HOUSEHOLD_SUBCAT_META[value]?.label || value} households`;
  if (typeof showToast === "function") showToast(label, gisIcon("layers"));
}
