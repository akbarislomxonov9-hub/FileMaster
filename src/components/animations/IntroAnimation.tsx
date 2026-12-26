import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useAppReducedMotion } from '../../hooks/useReducedMotion';

interface IntroAnimationProps {
  visible: boolean;
  onComplete: () => void;
}

export function IntroAnimation({ visible, onComplete }: IntroAnimationProps) {
  const [progress, setProgress] = useState(0);
  const reduced = useAppReducedMotion();

  useEffect(() => {
    if (!visible) return;
    setProgress(0);

    let cancelled = false;
    let readyCount = 0;
    const totalMilestones = 3; // DOM ready, fonts ready, initial frame settled

    const bump = () => {
      readyCount = Math.min(totalMilestones, readyCount + 1);
      const target = Math.round((readyCount / totalMilestones) * 90);
      if (!cancelled) {
        setProgress((prev) => Math.max(prev, target));
      }
    };

    const startTime = performance.now();

    // Milestone 1: document interactive/complete
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      bump();
    } else {
      window.addEventListener('DOMContentLoaded', bump, { once: true });
    }

    // Milestone 2: fonts ready
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(bump).catch(bump);
    } else {
      bump();
    }

    // Milestone 3: initial layout paint + smooth minimum presentation
    const frameTimer = window.setTimeout(() => {
      bump();
    }, reduced ? 200 : 520);

    const minDuration = reduced ? 450 : 1550;
    const poll = window.setInterval(() => {
      const elapsed = performance.now() - startTime;
      if (readyCount >= totalMilestones && elapsed >= minDuration) {
        window.clearInterval(poll);
        if (!cancelled) {
          setProgress(100);
          window.setTimeout(() => {
            if (!cancelled) onComplete();
          }, reduced ? 120 : 280);
        }
      }
    }, 60);

    // Safety cap so intro never blocks user
    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) {
        setProgress(100);
        onComplete();
      }
    }, 2400);

    return () => {
      cancelled = true;
      window.clearTimeout(frameTimer);
      window.clearTimeout(safetyTimer);
      window.clearInterval(poll);
    };
  }, [visible, onComplete, reduced]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="fm-intro"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0.15 : 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#090B12] px-6 text-[#F5F7FF]"
          role="status"
          aria-label="Loading FileMaster Pro"
        >
          {/* Ambient radial glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            <div className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#7965FF]/14 blur-[110px]" />
            <div className="absolute left-1/2 top-1/2 h-[260px] w-[260px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#35C8FF]/10 blur-[80px]" />
          </div>

          <div className="relative flex flex-col items-center">
            {/* Logo with subtle glowing ring & sweep shimmer */}
            <motion.div
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: 26, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex h-24 w-24 items-center justify-center"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.15, duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 rounded-[26px] border border-[#7965FF]/45 shadow-[0_0_40px_rgba(121,101,255,0.3)]"
              />
              <div className="relative h-20 w-20 rounded-[22px] bg-[#101522] border border-white/15 overflow-hidden flex items-center justify-center">
                <svg viewBox="0 0 36 36" fill="none" className="h-12 w-12" aria-hidden="true">
                  <defs>
                    <linearGradient id="introGrad" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#7965FF" />
                      <stop offset="100%" stopColor="#35C8FF" />
                    </linearGradient>
                  </defs>
                  <rect
                    x="5"
                    y="8"
                    width="17"
                    height="22"
                    rx="3.5"
                    fill="url(#introGrad)"
                    fillOpacity="0.28"
                    stroke="url(#introGrad)"
                    strokeWidth="1.75"
                  />
                  <rect
                    x="12"
                    y="5"
                    width="19"
                    height="23"
                    rx="3.5"
                    fill="#151C2B"
                    stroke="url(#introGrad)"
                    strokeWidth="1.9"
                  />
                  <path
                    d="M17 13H26M17 18H23.5M17 23H20.5"
                    stroke="#F5F7FF"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                </svg>
                {!reduced && (
                  <div
                    aria-hidden="true"
                    className="fm-logo-sweep pointer-events-none absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                    style={{ animationDelay: '0.45s' }}
                  />
                )}
              </div>
            </motion.div>

            {/* Brand Name */}
            <motion.div
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="mt-6 text-center"
            >
              <div className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                FileMaster <span className="text-[#7965FF]">Pro</span>
              </div>
              <p className="mt-2 text-sm sm:text-[15px] text-[#9AA5BA] tracking-[0.01em]">
                Your Files. One Powerful Workspace.
              </p>
            </motion.div>

            {/* Real Readiness Progress Bar */}
            <motion.div
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35, duration: 0.4 }}
              className="mt-8 w-56 sm:w-64"
            >
              <div className="h-[3px] w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#7965FF] to-[#35C8FF] transition-[width] duration-300 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-xs font-mono-tabular text-[#9AA5BA]">
                <span>Initializing</span>
                <span>{progress}%</span>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
