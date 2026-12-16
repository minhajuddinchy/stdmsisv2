// টুনি — the little bird mascot. Pure SVG (no image to download), blinks and bobs gently (motion is switched off for "reduce motion").
export function Mascot({ size = 72 }) {
  return <svg className="mascot" width={size} height={size} viewBox="0 0 96 96" role="img" aria-label="টুনি পাখি">
    <ellipse cx="48" cy="87" rx="20" ry="4" fill="#000" opacity=".08" />
    <ellipse cx="48" cy="62" rx="27" ry="24" fill="var(--pri)" /><ellipse cx="48" cy="68" rx="16" ry="14" fill="var(--card)" opacity=".92" />
    <path d="M22 60q-9 11 3 21q7-8 5-20z" fill="var(--prih)" /><circle cx="48" cy="40" r="24" fill="var(--pri)" />
    <g className="eyes"><circle cx="39" cy="40" r="6.5" fill="#fff" /><circle cx="57" cy="40" r="6.5" fill="#fff" /><circle cx="40.5" cy="41" r="3.2" fill="#1b2a27" /><circle cx="55.5" cy="41" r="3.2" fill="#1b2a27" /></g>
    <path d="M43 49h10l-5 7z" fill="#f2b84b" /><path d="M26 21l22-10 22 10-22 9z" fill="#1b2a27" /><path d="M62 24v10" stroke="#f2b84b" strokeWidth="2.5" strokeLinecap="round" /><circle cx="62" cy="36" r="2.6" fill="#f2b84b" />
    <path d="M40 87v-4M56 87v-4" stroke="#f2b84b" strokeWidth="3" strokeLinecap="round" />
  </svg>;
}
