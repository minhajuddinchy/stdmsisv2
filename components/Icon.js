// <Ic n="home" /> renders a Material Symbol (see lib/icons.js). s = size in px.
export const Ic = ({ n, s }) => <span className="ms" aria-hidden="true" style={s ? { fontSize: s } : undefined}>{n}</span>;
