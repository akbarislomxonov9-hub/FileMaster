import { useEffect, useState } from 'react';
import { useTheme } from '../features/theme/ThemeContext';

export function useAppReducedMotion(): boolean {
  const { reduceMotion } = useTheme();
  const [systemPrefers, setSystemPrefers] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setSystemPrefers(media.matches);
    const onChange = (event: MediaQueryListEvent) => setSystemPrefers(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  return reduceMotion || systemPrefers;
}
