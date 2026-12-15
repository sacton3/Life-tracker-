// Bold Blocks themes. Colors match the theme designs approved on Dec 13.
export const THEMES = {
  mint: {
    name: "Mint",
    kind: "Normal (light)",
    bg: "#C9F2DF",
    ink: "#111111",
    line: "#111111",
    shadow: "#111111",
    card: "#FFFFFF",
    ctext: "#111111",
    muted: "#6B6B6B",
    work: "#4D7CFE",
    workT: "#FFFFFF",
    home: "#FF8A3D",
    homeT: "#111111",
    late: "#FF5C8A",
    lateT: "#111111",
    soon: "#FFE14D",
    soonT: "#111111",
    dark: "#111111",
    darkT: "#FFFFFF",
    workTint: "#B9CCFF",
    homeTint: "#FFD2B0",
    tintT: "#111111",
    track: "#FFFFFF",
    fill: "#111111",
  },
  night: {
    name: "Night",
    kind: "Dark mode",
    bg: "#14161B",
    ink: "#F4F4F0",
    line: "#F4F4F0",
    shadow: "#F4F4F0",
    card: "#22252D",
    ctext: "#F4F4F0",
    muted: "#9AA0AA",
    work: "#7096FF",
    workT: "#0E0F12",
    home: "#FF9A52",
    homeT: "#0E0F12",
    late: "#FF6E98",
    lateT: "#0E0F12",
    soon: "#FFE14D",
    soonT: "#0E0F12",
    dark: "#F4F4F0",
    darkT: "#14161B",
    workTint: "#2A3B70",
    homeTint: "#5C3518",
    tintT: "#F4F4F0",
    track: "#14161B",
    fill: "#F4F4F0",
  },
  bubblegum: {
    name: "Bubblegum",
    kind: "Fun theme",
    bg: "#FFC6DF",
    ink: "#2A0F2E",
    line: "#2A0F2E",
    shadow: "#2A0F2E",
    card: "#FFFFFF",
    ctext: "#2A0F2E",
    muted: "#8A6A84",
    work: "#6C4CF0",
    workT: "#FFFFFF",
    home: "#18C2A3",
    homeT: "#2A0F2E",
    late: "#FF4F4F",
    lateT: "#2A0F2E",
    soon: "#FFE14D",
    soonT: "#2A0F2E",
    dark: "#2A0F2E",
    darkT: "#FFFFFF",
    workTint: "#DCD3FF",
    homeTint: "#BDF3E8",
    tintT: "#2A0F2E",
    track: "#FFFFFF",
    fill: "#2A0F2E",
  },
  lime: {
    name: "Lime Grape",
    kind: "Fun theme",
    bg: "#D4FF5A",
    ink: "#2B1250",
    line: "#2B1250",
    shadow: "#2B1250",
    card: "#FFFFFF",
    ctext: "#2B1250",
    muted: "#6E5F86",
    work: "#7B3FE4",
    workT: "#FFFFFF",
    home: "#FF6B2C",
    homeT: "#2B1250",
    late: "#FF3D8B",
    lateT: "#2B1250",
    soon: "#7DE8FF",
    soonT: "#2B1250",
    dark: "#2B1250",
    darkT: "#FFFFFF",
    workTint: "#E2D3FF",
    homeTint: "#FFD7C2",
    tintT: "#2B1250",
    track: "#FFFFFF",
    fill: "#2B1250",
  },
};
// Quieter themes for work (added Dec 15): same blocks, calmer colors.
Object.assign(THEMES, {
  paper: {
    name: "Paper", kind: "Work (light)",
    bg: "#EFECE4", ink: "#1C2128", line: "#1C2128", shadow: "#1C2128", card: "#FFFFFF", ctext: "#1C2128", muted: "#666B73",
    work: "#2F5D8C", workT: "#FFFFFF", home: "#D08A3A", homeT: "#1C2128", late: "#C2413A", lateT: "#FFFFFF",
    soon: "#E9C46A", soonT: "#1C2128", dark: "#1C2128", darkT: "#FFFFFF", workTint: "#CFDCEB", homeTint: "#F2DDC4",
    tintT: "#1C2128", track: "#FFFFFF", fill: "#1C2128",
  },
  slate: {
    name: "Slate", kind: "Work (light)",
    bg: "#D9E1E8", ink: "#0F1720", line: "#0F1720", shadow: "#0F1720", card: "#FFFFFF", ctext: "#0F1720", muted: "#5C6875",
    work: "#1F4E79", workT: "#FFFFFF", home: "#2A9D8F", homeT: "#0F1720", late: "#C8414F", lateT: "#FFFFFF",
    soon: "#F2D36B", soonT: "#0F1720", dark: "#0F1720", darkT: "#FFFFFF", workTint: "#C7D6E6", homeTint: "#C3E8E3",
    tintT: "#0F1720", track: "#FFFFFF", fill: "#0F1720",
  },
  graphite: {
    name: "Graphite", kind: "Work (dark)",
    bg: "#2A2E35", ink: "#E8EAED", line: "#E8EAED", shadow: "#121418", card: "#363B43", ctext: "#E8EAED", muted: "#A6ACB5",
    work: "#6E98EC", workT: "#0E0F12", home: "#E0A458", homeT: "#0E0F12", late: "#E5636F", lateT: "#0E0F12",
    soon: "#E8D27A", soonT: "#0E0F12", dark: "#E8EAED", darkT: "#2A2E35", workTint: "#2E3F63", homeTint: "#5A4326",
    tintT: "#E8EAED", track: "#2A2E35", fill: "#E8EAED",
  },
});
export const THEME_ORDER = ["mint", "night", "paper", "slate", "graphite", "bubblegum", "lime"];

const VAR_NAMES = {
  bg: '--bg', ink: '--ink', line: '--line', shadow: '--shadow', card: '--card', ctext: '--ctext',
  muted: '--muted', work: '--work', workT: '--work-t', home: '--home', homeT: '--home-t',
  late: '--late', lateT: '--late-t', soon: '--soon', soonT: '--soon-t', dark: '--dark',
  darkT: '--dark-t', workTint: '--work-tint', homeTint: '--home-tint', tintT: '--tint-t',
  track: '--track', fill: '--fill',
};

export function applyTheme(key) {
  const t = THEMES[key] || THEMES.mint;
  const root = document.documentElement;
  for (const [field, cssVar] of Object.entries(VAR_NAMES)) root.style.setProperty(cssVar, t[field]);
  root.dataset.theme = key;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t.bg);
}

// Sunset for the "Night after sunset" option. Uses the standard NOAA
// approximation; the default spot is near Sam's area and can be changed.
export function sunTimes(date = new Date(), lat = 38.21, lon = -85.22) {
  const rad = Math.PI / 180;
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const day = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 864e5);
  const g = (2 * Math.PI / 365) * (day - 1);
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
    + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl))
    - Math.tan(lat * rad) * Math.tan(decl)) / rad;
  const midnightUtc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const sunrise = new Date(midnightUtc + (720 - 4 * (lon + ha) - eqTime) * 6e4);
  const sunset = new Date(midnightUtc + (720 - 4 * (lon - ha) - eqTime) * 6e4);
  return { sunrise, sunset };
}

export function pickTheme(pref, now = new Date()) {
  if (!pref.nightAfterSunset) return pref.theme;
  const { sunrise, sunset } = sunTimes(now);
  return now >= sunset || now < sunrise ? 'night' : pref.theme;
}
