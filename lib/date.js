// Bangladesh time (UTC+6), independent of the server/browser timezone
const bd = () => new Date(Date.now() + 6 * 36e5);
export const ymBD = () => bd().toISOString().slice(0, 7);
export const dayBD = () => bd().toISOString().slice(8, 10);
