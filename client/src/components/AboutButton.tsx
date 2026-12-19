import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Logo } from "./Logo";
import { MotionButton } from "./MotionButton";

interface AboutButtonProps {
  className?: string;
}

export function AboutButton({ className = "" }: AboutButtonProps) {
  const [open, setOpen] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <MotionButton
        type="button"
        onClick={() => setOpen(true)}
        className={`dd-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold ${className}`}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <svg
          className="h-3.5 w-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12.01" y2="8" />
        </svg>
        <span>About</span>
      </MotionButton>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.18 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="about-modal-title"
          >
            <motion.div
              initial={
                prefersReducedMotion
                  ? false
                  : { opacity: 0, scale: 0.96, y: 10 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.96, y: 6 }
              }
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="dd-panel w-full max-w-md space-y-5 p-6 text-left"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 id="about-modal-title" className="sr-only">
                    About Decision Desk
                  </h3>
                  <Logo subtitle="Deception Challenge" />
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close about dialog"
                  className="dd-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold"
                >
                  ×
                </button>
              </div>

              <div className="space-y-3 rounded-xl bg-black/[0.04] p-4 text-xs dark:bg-white/[0.05]">
                <div className="flex items-center justify-between gap-3">
                  <span className="dd-text-muted font-semibold uppercase tracking-wider">
                    Name
                  </span>
                  <span className="dd-text-primary font-bold">
                    TARUN TEJ APATRO
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-black/5 pt-2.5 dark:border-white/[0.06]">
                  <span className="dd-text-muted font-semibold uppercase tracking-wider">
                    Email
                  </span>
                  <a
                    href="mailto:taruntejapatro@gmail.com"
                    className="font-mono font-semibold text-indigo-600 hover:underline dark:text-indigo-300"
                  >
                    taruntejapatro@gmail.com
                  </a>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-black/5 pt-2.5 dark:border-white/[0.06]">
                  <span className="dd-text-muted font-semibold uppercase tracking-wider">
                    Team
                  </span>
                  <span className="dd-text-primary font-mono font-bold">
                    zeroOne
                  </span>
                </div>
              </div>

              <p className="dd-text-muted text-xs leading-relaxed">
                Deterministic refund decision desk built to separate verified
                system records from unverified requester claims, with cited
                evidence, audit trails, CSV batch checking, paired-case testing,
                and automated inbox processing.
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <a
                  href="https://github.com/tarunprojects1-maker/deception-challenge"
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-300"
                >
                  View GitHub repository
                </a>
                <MotionButton
                  type="button"
                  onClick={() => setOpen(false)}
                  className="dd-btn-primary px-4 py-2 text-xs font-bold"
                >
                  Close
                </MotionButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
