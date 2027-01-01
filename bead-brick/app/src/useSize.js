import { useEffect, useState } from 'react';
/** Width of an element and height of the window, kept up to date. Also redraws once the web font and theme settle. */
export function useSize(ref) {
  const [s, set] = useState({ w: 0, vh: window.innerHeight, t: 0 });
  useEffect(() => {
    const go = () => set((o) => ({ w: ref.current?.clientWidth || 0, vh: window.innerHeight, t: o.t + 1 })), ro = new ResizeObserver(go); ro.observe(ref.current);
    const mo = new MutationObserver(go), mq = matchMedia('(prefers-color-scheme: dark)'); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    addEventListener('resize', go); mq.addEventListener('change', go); document.fonts?.ready.then(go);
    return () => { ro.disconnect(); mo.disconnect(); removeEventListener('resize', go); mq.removeEventListener('change', go); };
  }, [ref]);
  return s;
}
