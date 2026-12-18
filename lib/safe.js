// Small security helpers shared by the pages.
// safeUrl: only plain http(s) links are ever used in href / window.open (blocks javascript:, data: ... links)
export const safeUrl = u => /^https?:\/\/[^\s<>"']+$/i.test(String(u || '').trim()) ? String(u).trim() : '';
// csvCell: quotes a value and defuses spreadsheet formulas (=, +, -, @) so an exported CSV can never run code when opened in Excel
export const csvCell = v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
