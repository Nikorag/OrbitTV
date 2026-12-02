const t0 = Date.now();
/** Timestamped log line (ms since launch) so slow startup phases show up in logcat. */
export const dbg = (msg: string) => console.log(`[orbit +${Date.now() - t0}ms] ${msg}`);
