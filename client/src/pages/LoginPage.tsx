import { type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AboutButton } from "../components/AboutButton";
import { LoginArt } from "../components/LoginArt";
import { MotionButton } from "../components/MotionButton";
import { useAppContext } from "../context/AppContext";

const TITLE_TEXT = "DECISION DESK";

interface FeatureTile {
  label: string;
  icon: ReactNode;
}

const FEATURE_TILES: FeatureTile[] = [
  {
    label: "Policy",
    icon: (
      <svg
        className="h-5 w-5 text-[#1E2A44] dark:text-slate-100"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="8" y1="13" x2="16" y2="13" />
        <line x1="8" y1="17" x2="13" y2="17" />
      </svg>
    ),
  },
  {
    label: "Transactions",
    icon: (
      <svg
        className="h-5 w-5 text-[#1E2A44] dark:text-slate-100"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <line x1="2" y1="10" x2="22" y2="10" />
      </svg>
    ),
  },
  {
    label: "Register",
    icon: (
      <svg
        className="h-5 w-5 text-[#1E2A44] dark:text-slate-100"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    ),
  },
  {
    label: "Audit log",
    icon: (
      <svg
        className="h-5 w-5 text-[#1E2A44] dark:text-slate-100"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <polyline points="12 7 12 12 15.5 14" />
      </svg>
    ),
  },
];

export function LoginPage() {
  const { darkMode, toggleDarkMode, enterApp } = useAppContext();
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className={darkMode ? "dark" : ""}>
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#F5F6FA] px-4 py-12 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
        <LoginArt />

        <div className="fixed right-4 top-4 z-20 flex items-center gap-2">
          <AboutButton className="dd-login-tile !rounded-[18px] bg-white/75 text-[#1E2A44] backdrop-blur-md dark:bg-[#0b1020]/70 dark:text-white" />
          <MotionButton
            type="button"
            onClick={toggleDarkMode}
            className="dd-login-tile bg-white/75 px-3.5 py-2 text-xs font-semibold text-[#1E2A44] backdrop-blur-md transition dark:bg-[#0b1020]/70 dark:text-white"
            aria-pressed={darkMode}
          >
            {darkMode ? "Light mode" : "Dark mode"}
          </MotionButton>
        </div>

        <main className="relative z-10 flex w-full max-w-5xl flex-col items-center">
          {/* Title: larger DECISION DESK with per-letter fade-in + passing light wave */}
          <h1
            className="flex flex-wrap items-center justify-center gap-x-[0.55em] text-center text-4xl font-extrabold uppercase tracking-[0.14em] text-[#1E2A44] dark:text-slate-100 sm:text-5xl md:text-6xl lg:text-7xl md:tracking-[0.2em]"
            aria-label={TITLE_TEXT}
          >
            {TITLE_TEXT.split(" ").map((word, wIdx) => {
              const offset = wIdx === 0 ? 0 : TITLE_TEXT.indexOf(" ") + 1;
              return (
                <span key={word} className="inline-flex whitespace-nowrap">
                  {word.split("").map((char, cIdx) => {
                    const letterIndex = offset + cIdx;
                    return (
                      <motion.span
                        key={cIdx}
                        aria-hidden="true"
                        initial={prefersReducedMotion ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : {
                                duration: 0.28,
                                delay: letterIndex * 0.04,
                                ease: "easeOut",
                              }
                        }
                        style={
                          prefersReducedMotion
                            ? undefined
                            : { animationDelay: `${0.7 + letterIndex * 0.09}s` }
                        }
                        className="dd-title-letter inline-block"
                      >
                        {char}
                      </motion.span>
                    );
                  })}
                </span>
              );
            })}
          </h1>

          {/* Subtitle */}
          <p className="mt-2.5 text-center text-sm font-medium text-slate-500 dark:text-slate-400">
            Refund decisions you can explain
          </p>

          {/* Four glass feature tiles (2x2 on <768px, 4 in a row on md+), 8px float */}
          <div className="mt-8 grid w-full max-w-xl grid-cols-2 gap-4 md:grid-cols-4">
            {FEATURE_TILES.map((tile, idx) => (
              <motion.div
                key={tile.label}
                animate={
                  prefersReducedMotion ? undefined : { y: [0, -8, 0] }
                }
                transition={
                  prefersReducedMotion
                    ? undefined
                    : {
                        duration: 5.2 + idx * 0.5,
                        delay: idx * 0.75,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }
                }
                className="dd-login-tile flex flex-col items-center justify-center gap-2.5 px-4 py-5"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/60 dark:bg-white/10">
                  {tile.icon}
                </div>
                <span className="text-xs font-semibold text-[#1E2A44] dark:text-slate-100">
                  {tile.label}
                </span>
              </motion.div>
            ))}
          </div>

          {/* Get started action */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.45, ease: "easeOut" }
            }
            className="mt-10 flex flex-col items-center gap-3"
          >
            <MotionButton
              type="button"
              onClick={enterApp}
              className="dd-btn-primary rounded-2xl bg-[#262B40] px-10 py-3.5 text-base font-bold text-white shadow-xl transition hover:bg-[#1E2336] dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              Get started →
            </MotionButton>
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              No login required · Instant access for reviewers and judges
            </p>
          </motion.div>
        </main>
      </div>
    </div>
  );
}
