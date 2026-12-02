/**
 * Browser stand-in for the Android TV remote:
 *  - arrow keys move focus spatially between focusable elements
 *  - Enter / Space press the focused element (handled natively by Pressable)
 *  - Escape / Backspace act as the Back button (drives BackHandler listeners)
 *  - keys are forwarded to useTVEventHandler (left/right/up/down/select/playPause)
 */
import { BackHandler } from 'react-native';
import { tvListeners } from './tv.web';

// react-native-web's BackHandler never fires, so track listeners ourselves.
const backListeners: (() => boolean | null | undefined)[] = [];
const origAdd = BackHandler.addEventListener.bind(BackHandler);
(BackHandler as any).addEventListener = (name: string, fn: () => boolean | null | undefined) => {
  if (name !== 'hardwareBackPress') return origAdd(name as any, fn as any);
  backListeners.push(fn);
  return { remove: () => { const i = backListeners.indexOf(fn); if (i >= 0) backListeners.splice(i, 1); } };
};

const SELECTOR = '[tabindex="0"], input, textarea, button, a[href]';
type Dir = 'left' | 'right' | 'up' | 'down';

function candidates(): HTMLElement[] {
  const modal = document.querySelector('[data-modal]');
  const root: ParentNode = modal ?? document;
  return Array.from(root.querySelectorAll<HTMLElement>(SELECTOR)).filter((el) => {
    if ((el as HTMLInputElement).disabled) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
}

function move(dir: Dir) {
  const all = candidates();
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || !all.includes(cur)) {
    all.find((el) => el.hasAttribute('data-tv-preferred'))?.focus() ?? all[0]?.focus();
    return;
  }
  if (cur.getAttribute('data-tv-trap')?.split(' ').includes(dir)) return; // parent handles this key
  const c = cur.getBoundingClientRect();
  const cx = c.left + c.width / 2, cy = c.top + c.height / 2;
  let best: HTMLElement | null = null, bestScore = Infinity;
  for (const el of all) {
    if (el === cur) continue;
    const r = el.getBoundingClientRect();
    const dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
    const [main, cross] = dir === 'left' || dir === 'right' ? [dir === 'right' ? dx : -dx, dy] : [dir === 'down' ? dy : -dy, dx];
    if (main <= 1) continue;
    const score = main + Math.abs(cross) * 3;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) {
    // Focus without the browser's own (minimal, instant) scroll, then centre the element in every scrollable
    // ancestor with one smooth movement - so the cursor is centred, not stuck on the bottom visible row.
    best.focus({ preventScroll: true });
    best.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  }
}

const KEYS: Record<string, string> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  Enter: 'select', r: 'longSelect', o: 'longSelect', ' ': 'playPause', MediaPlayPause: 'playPause', MediaRewind: 'rewind', MediaFastForward: 'fastForward',
};

function emit(eventType: string) {
  tvListeners.forEach((l) => l({ eventType, eventKeyAction: 0 }));
}

window.addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement | null;
  const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');

  if (e.key === 'Escape' || (e.key === 'Backspace' && !typing)) {
    e.preventDefault();
    for (let i = backListeners.length - 1; i >= 0; i--) if (backListeners[i]()) return;
    return;
  }

  const type = KEYS[e.key];
  if (!type) return;
  const dir = (['left', 'right', 'up', 'down'] as const).find((d) => d === type);
  if (typing && (type === 'left' || type === 'right' || type === 'playPause')) return; // let the text field have these
  if (type === 'playPause' && e.key === ' ' && t && t.getAttribute('tabindex') === '0') { emit(type); return; }
  if (dir) { e.preventDefault(); move(dir); }
  emit(type);
});

const style = document.createElement('style');
style.textContent = '*:focus{outline:none !important}';
document.head.appendChild(style);
