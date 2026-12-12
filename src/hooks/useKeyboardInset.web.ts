import { useEffect, useState } from 'react';

/**
 * Web version: how much of the page the phone's keyboard covers.
 *
 * Mobile Safari does not resize the page when the keyboard opens. It shrinks
 * the visual viewport and scrolls the whole page up, which pushed the chat
 * header off the top and left the text field under the keyboard. We undo that
 * scroll and pad the screen by the covered amount instead, so the layout
 * always fits the part of the screen that is still visible.
 */
export function useKeyboardInset(_bottomInset = 0): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;

    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (window.scrollY !== 0 || document.documentElement.scrollTop !== 0) {
          window.scrollTo(0, 0);
        }
        const covered = window.innerHeight - vv.height - vv.offsetTop;
        // Ignore small differences from toolbars resizing, not the keyboard.
        setInset(covered > 80 ? Math.round(covered) : 0);
      });
    };

    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    window.addEventListener('scroll', update);
    update();
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      window.removeEventListener('scroll', update);
    };
  }, []);

  return inset;
}
