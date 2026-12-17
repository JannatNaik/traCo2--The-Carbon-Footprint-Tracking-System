/**
 * Shared date utilities for ISO timestamps and YYYY-MM-DD date filtering.
 */
function nowIso() {
  return new Date().toISOString();
}

function toDateStr(dt) {
  if (!dt) return '';
  if (dt instanceof Date) return dt.toISOString().slice(0, 10);
  const str = String(dt).trim();
  return str.slice(0, 10);
}

function daysAgoDateStr(daysBack, refDate = new Date()) {
  const d = new Date(refDate);
  d.setDate(d.getDate() - daysBack);
  return d.toISOString().slice(0, 10);
}

function isDateBetween(dt, startDate, endDate) {
  const d = toDateStr(dt);
  if (!d) return false;
  return d >= startDate && d <= endDate;
}

function isDateOnOrAfter(dt, startDate) {
  const d = toDateStr(dt);
  if (!d) return false;
  return d >= startDate;
}

module.exports = {
  nowIso,
  toDateStr,
  daysAgoDateStr,
  isDateBetween,
  isDateOnOrAfter,
};
