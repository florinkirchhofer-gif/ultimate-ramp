const cache = {};
export function formatNumber(v, digits = 0) {
  const f = (cache[digits] ||= new Intl.NumberFormat('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
  return f.format(v);
}
export function formatMoney(v) {
  const a = Math.abs(v);
  if (a >= 1e12) return formatNumber(v / 1e12, 2) + ' Bio. $';
  if (a >= 1e9) return formatNumber(v / 1e9, 2) + ' Mrd. $';
  if (a >= 1e7) return formatNumber(v / 1e6, 2) + ' Mio. $';
  return formatNumber(v) + ' $';
}
export const formatMeters = (m) => (m >= 1e6 ? formatNumber(m / 1000) + ' km' : formatNumber(Math.floor(m)) + ' m');
