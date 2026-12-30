import { useEffect } from 'react';
import { useAtmosStore } from '../stores/atmosStore';

export function useThemeSync() {
  const theme = useAtmosStore((s) => s.preferences.theme);
  const reducedMotionPref = useAtmosStore((s) => s.preferences.reducedMotion);

  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      const useDark = theme === 'dark' || (theme === 'system' && mq.matches);
      root.classList.toggle('dark', useDark);
    };

    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = String(reducedMotionPref);
  }, [reducedMotionPref]);
}

export function useReducedMotion(): boolean {
  const pref = useAtmosStore((s) => s.preferences.reducedMotion);
  const sys =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return pref || sys;
}
