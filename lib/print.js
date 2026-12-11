// Opens the browser print dialog (choose "Save as PDF") for an HTML snippet. Bangla renders correctly via web fonts.
export const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CSS = `body{font:13px/1.5 Inter,'Hind Siliguri',sans-serif;color:#111;margin:24px}h1{font-size:20px;margin:0}h2{font-size:15px;margin:18px 0 6px;border-bottom:1px solid #ccc;padding-bottom:3px}
table{width:100%;border-collapse:collapse}td,th{padding:5px 6px;border-bottom:1px solid #e3e3e3;text-align:left;vertical-align:top}th{width:34%;color:#555;font-weight:500}.box{border:2px dashed #333;padding:10px 14px;margin:12px 0;font-size:15px}.m{color:#666}.pw{font:700 20px ui-monospace,Menlo,Consolas,'Courier New',monospace;letter-spacing:.1em;background:#f2f2f2;padding:2px 10px;border-radius:4px}`;
export function printHTML(body, title = 'Document') {
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  f.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600&family=Inter:wght@400;600&display=swap" rel="stylesheet"><style>${CSS}</style></head><body>${body}</body></html>`;
  f.onload = () => { const w = f.contentWindow; (w.document.fonts?.ready || Promise.resolve()).then(() => setTimeout(() => { w.focus(); w.print(); setTimeout(() => f.remove(), 3000); }, 300)); };
  document.body.appendChild(f);
}
