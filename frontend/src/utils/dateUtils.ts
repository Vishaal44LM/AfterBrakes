/**
 * Formats any date string or Date object into the standard DD/MM/YYYY format.
 * Prevents timezone offset bugs by regex-parsing ISO / YYYY-MM-DD strings directly.
 */
export const formatDateDDMMYYYY = (dateVal?: string | Date | null): string => {
  if (!dateVal) return '';

  if (dateVal instanceof Date) {
    if (isNaN(dateVal.getTime())) return '';
    const day = String(dateVal.getDate()).padStart(2, '0');
    const month = String(dateVal.getMonth() + 1).padStart(2, '0');
    const year = dateVal.getFullYear();
    return `${day}/${month}/${year}`;
  }

  const str = String(dateVal).trim();
  if (!str) return '';

  // Matches YYYY-MM-DD or YYYY/MM/DD (e.g. 2026-10-12, 2026-10-12T...)
  const ymdMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = ymdMatch[2].padStart(2, '0');
    const day = ymdMatch[3].padStart(2, '0');
    return `${day}/${month}/${year}`;
  }

  // Matches DD-MM-YYYY or DD/MM/YYYY (e.g. 12-10-2026 or 12/10/2026)
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    return `${day}/${month}/${year}`;
  }

  // Fallback for timestamp or RFC date strings
  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }

  return str;
};

/**
 * Formats a booking ID to standard AB format (e.g. AB0989095909).
 */
export const formatBookingId = (rawBookingId?: any): string => {
  const rawId = String(rawBookingId || '').replace(/^bk-?/, '').replace(/\D/g, '');
  return 'AB' + (rawId ? rawId.slice(-10).padStart(10, '0') : '0989095909');
};
