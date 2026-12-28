// Sunrise and sunset (standard NOAA approximation), for going dark in the evening.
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
