import { isTouch } from './settings';
/** Whether this device can hand a file to other apps. */
export const canShare = (f: File) => !!navigator.canShare?.({ files: [f] });
/** Phones get their share sheet, computers a download. False when the player changed their mind. */
export async function give(f: File, share = isTouch) {
  if (share && canShare(f)) { try { await navigator.share({ files: [f], title: 'ALTAVIA' }); return true; } catch (e: any) { if (e?.name === 'AbortError') return false; } } const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
}
