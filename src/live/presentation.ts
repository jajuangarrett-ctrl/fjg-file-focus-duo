export const VOICE_SPLIT_MIN_WIDTH = 720;
const VOICE_SPLIT_EXIT_WIDTH = 680;

export function canSplitVoice(width: number, alreadySplit: boolean): boolean {
  return width >= (alreadySplit ? VOICE_SPLIT_EXIT_WIDTH : VOICE_SPLIT_MIN_WIDTH);
}

const voiceViewportProperties = ['left', 'top', 'width', 'height'] as const;

/** Follow the space available to the native modal or workspace, including the iOS keyboard. */
export function followVoiceViewport(host: HTMLElement, onWidth: (width: number) => void, reserveNavbar = false): () => void {
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  if (!win) return () => {};
  const visual = win.visualViewport;
  let frame = 0;
  const measure = () => {
    frame = 0;
    const rect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) { onWidth(0); return; }
    const left = Math.max(rect.left, visual?.offsetLeft ?? 0);
    const top = Math.max(rect.top, visual?.offsetTop ?? 0);
    const viewportBottom = (visual?.offsetTop ?? 0) + (visual?.height ?? win.innerHeight);
    const width = Math.min(rect.right, (visual?.offsetLeft ?? 0) + (visual?.width ?? win.innerWidth)) - left;
    const navbar = reserveNavbar ? doc.querySelector('.mobile-navbar')?.getBoundingClientRect() : undefined;
    const navTop = navbar && navbar.width > 0 && navbar.height > 0 && navbar.top > top ? navbar.top : Infinity;
    const height = Math.min(rect.bottom, viewportBottom, navTop) - top;
    if (width <= 0 || height <= 0) { onWidth(0); return; }
    const pixels = [left - rect.left, top - rect.top, width, height];
    voiceViewportProperties.forEach((key, i) => {
      const prop = `--fjgduo-voice-${key}`, value = `${pixels[i]}px`;
      if (host.style.getPropertyValue(prop) !== value) host.style.setProperty(prop, value);
    });
    host.classList.toggle('fjgduo-vault-live-keyboard', rect.bottom - viewportBottom > 80);
    onWidth(width);
  };
  const schedule = () => { if (!frame) frame = win.requestAnimationFrame(measure); };
  const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(schedule);
  observer?.observe(host);
  // A sliding drawer moves the workspace with a transform, which does not
  // resize its border box. Watch that host only and take the final animation sample.
  const motion = reserveNavbar && typeof MutationObserver !== 'undefined' ? new MutationObserver(schedule) : undefined;
  motion?.observe(host, { attributes: true, attributeFilter: ['style'] });
  if (reserveNavbar) {
    host.addEventListener('transitionend', schedule);
    host.addEventListener('animationend', schedule);
  }
  win.addEventListener('resize', schedule);
  visual?.addEventListener('resize', schedule);
  visual?.addEventListener('scroll', schedule);
  const stop = () => {
    if (frame) win.cancelAnimationFrame(frame);
    observer?.disconnect();
    motion?.disconnect();
    if (reserveNavbar) {
      host.removeEventListener('transitionend', schedule);
      host.removeEventListener('animationend', schedule);
    }
    win.removeEventListener('resize', schedule);
    visual?.removeEventListener('resize', schedule);
    visual?.removeEventListener('scroll', schedule);
    voiceViewportProperties.forEach(key => host.style.removeProperty(`--fjgduo-voice-${key}`));
    host.classList.remove('fjgduo-vault-live-keyboard');
  };
  try { measure(); } catch (error) { stop(); throw error; }
  return stop;
}

/** Size the modal container from the visual viewport itself, not from the
 * keyboard-obscured or panned native modal box. Mirrors Objective Manager. */
export function followModalViewport(host: HTMLElement, onWidth: (width: number) => void): () => void {
  const win = host.ownerDocument.defaultView;
  if (!win) return () => {};
  const visual = win.visualViewport;
  let frame: number | undefined;
  const measure = () => {
    frame = undefined;
    const width = visual?.width ?? win.innerWidth;
    const height = visual?.height ?? win.innerHeight;
    if (width <= 0 || height <= 0) return;
    const pixels = [visual?.offsetLeft ?? 0, visual?.offsetTop ?? 0, width, height];
    voiceViewportProperties.forEach((key, i) => host.style.setProperty(`--fjgduo-voice-${key}`, `${pixels[i]}px`));
    // Size from the visible height even if the host resizes its layout viewport too.
    const covered = !!visual && Math.abs(visual.scale - 1) < 0.02 && win.innerHeight - height > 80;
    host.classList.toggle('fjgduo-vault-live-keyboard', covered);
    onWidth(width);
  };
  const schedule = () => {
    if (frame === undefined) frame = win.requestAnimationFrame(measure);
  };
  win.addEventListener('resize', schedule);
  visual?.addEventListener('resize', schedule);
  visual?.addEventListener('scroll', schedule);
  measure();
  return () => {
    if (frame !== undefined) win.cancelAnimationFrame(frame);
    win.removeEventListener('resize', schedule);
    visual?.removeEventListener('resize', schedule);
    visual?.removeEventListener('scroll', schedule);
    voiceViewportProperties.forEach(key => host.style.removeProperty(`--fjgduo-voice-${key}`));
    host.classList.remove('fjgduo-vault-live-keyboard');
  };
}

/** An open overlay may translate the root but it does not consume layout
 * width. Only dock inside a real adjacent, layout-consuming left drawer. */
export function pinnedLeftVoiceBounds(
  root: DOMRect, drawer: DOMRect, viewport: {left: number; top: number; width: number; height: number}
): {left: number; top: number; width: number; height: number} | undefined {
  const viewportRight = viewport.left + viewport.width;
  const left = Math.max(drawer.left, viewport.left);
  const right = Math.min(drawer.right, root.left, viewportRight);
  const top = Math.max(drawer.top, root.top, viewport.top);
  const bottom = Math.min(drawer.bottom, root.bottom, viewport.top + viewport.height);
  if (viewport.width < 680 || right - left < 244 || Math.min(root.right, viewportRight) - root.left < 285 ||
      bottom - top < 110 || Math.abs(drawer.right - root.left) > 24 ||
      root.right > viewportRight + 24 || drawer.left < viewport.left - 24) return;
  return {left, top, width: right - left, height: bottom - top};
}
