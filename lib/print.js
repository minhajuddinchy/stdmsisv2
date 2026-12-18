// Opens the browser print dialog (choose "Save as PDF") for an HTML snippet. Bangla renders correctly via web fonts.
// opts.slip = true -> small admission-slip page (4.135 x 5.845 inches). Every document gets /logo.png at the top right.
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BASE = `@page{size:A4;margin:14mm}body{font:13px/1.5 Inter,'Hind Siliguri',sans-serif;color:#111;margin:0;position:relative}h1{font-size:20px;margin:0;padding-right:38%}h2{font-size:15px;margin:18px 0 6px;border-bottom:1px solid #ccc;padding-bottom:3px}
table{width:100%;border-collapse:collapse}td,th{padding:5px 6px;border-bottom:1px solid #e3e3e3;text-align:left;vertical-align:top}th{width:34%;color:#555;font-weight:500}.box{border:2px dashed #333;padding:10px 14px;margin:12px 0;font-size:15px}.m{color:#666}
.pw{font:700 20px ui-monospace,Menlo,Consolas,'Courier New',monospace;letter-spacing:.1em;background:#f2f2f2;padding:2px 10px;border-radius:4px}
.lg{position:absolute;top:0;right:0;max-width:34%;max-height:56px;width:auto;height:auto}`;
const SLIP = `@page{size:4.135in 5.845in;margin:6mm}body{font-size:10.5px;line-height:1.4}h1{font-size:15px}h2{font-size:12px;margin:10px 0 4px}td,th{padding:3px 4px}.box{padding:6px 10px;margin:8px 0;font-size:12px}.pw{font-size:15px;padding:1px 6px}.lg{max-height:38px}`;
export function printHTML(body, title = 'Document', opts = {}) {
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  f.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600&family=Inter:wght@400;600&display=swap" rel="stylesheet"><style>${BASE}${opts.slip ? SLIP : ''}</style></head><body><img class="lg" src="${location.origin}/logo.png" alt="" onerror="this.remove()">${body}</body></html>`;
  f.onload = () => { const w = f.contentWindow; (w.document.fonts?.ready || Promise.resolve()).then(() => setTimeout(() => { w.focus(); w.print(); setTimeout(() => f.remove(), 3000); }, 300)); };
  document.body.appendChild(f);
}
