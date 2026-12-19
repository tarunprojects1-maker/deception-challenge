import { useState, type FormEvent, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ApiError } from "../api";
import { AnimatedBackground } from "../components/AnimatedBackground";
import { LoginArt } from "../components/LoginArt";
import { Logo } from "../components/Logo";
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
        className="h-5 w-5 text-[#1E2A44] dark:text-slate-200"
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
        className="h-5 w-5 text-[#1E2A44] dark:text-slate-200"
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
        className="h-5 w-5 text-[#1E2A44] dark:text-slate-200"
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
        className="h-5 w-5 text-[#1E2A44] dark:text-slate-200"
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
  const { darkMode, toggleDarkMode, signIn } = useAppContext();
  const prefersReducedMotion = useReducedMotion();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await signIn(username.trim(), password);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError("Invalid username or password.");
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to sign in. Please try again.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={darkMode ? "dark" : ""}>
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#F5F6FA] px-4 py-12 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
        <div className="pointer-events-none fixed inset-0 z-0 opacity-40">
          <AnimatedBackground />
        </div>
        <LoginArt />

        <MotionButton
          type="button"
          onClick={toggleDarkMode}
          className="fixed right-4 top-4 z-20 rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-md transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/85 dark:text-slate-200 dark:hover:bg-slate-800"
          aria-pressed={darkMode}
        >
          {darkMode ? "Light mode" : "Dark mode"}
        </MotionButton>

        <div className="relative z-10 flex w-full max-w-2xl flex-col items-center">
          {/* Title: DECISION DESK with per-letter fade-in (40 ms apart) */}
          <h1
            className="text-center text-3xl font-extrabold uppercase tracking-[0.2em] text-[#1E2A44] dark:text-slate-100 sm:text-4xl md:text-5xl md:tracking-[0.24em]"
            aria-label={TITLE_TEXT}
          >
            {TITLE_TEXT.split("").map((char, idx) => (
              <motion.span
                key={idx}
                aria-hidden="true"
                initial={prefersReducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.28, delay: idx * 0.04, ease: "easeOut" }
                }
                className="inline-block"
              >
                {char === " " ? "\u00A0" : char}
              </motion.span>
            ))}
          </h1>

          {/* Subtitle */}
          <p className="mt-2.5 text-center text-sm font-medium text-slate-500 dark:text-slate-400">
            Refund decisions you can explain
          </p>

          {/* Four feature tiles (2x2 on <768px, 4 in a row on md+) */}
          <div className="mt-8 grid w-full max-w-xl grid-cols-2 gap-4 md:grid-cols-4">
            {FEATURE_TILES.map((tile, idx) => (
              <motion.div
                key={tile.label}
                animate={
                  prefersReducedMotion ? undefined : { y: [0, -4, 0] }
                }
                transition={
                  prefersReducedMotion
                    ? undefined
                    : {
                        duration: 4.2,
                        delay: idx * 0.6,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }
                }
                className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-slate-200/70 bg-white px-4 py-5 shadow-md shadow-slate-200/70 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/30"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5F6FA] dark:bg-slate-800">
                  {tile.icon}
                </div>
                <span className="text-xs font-semibold text-[#1E2A44] dark:text-slate-200">
                  {tile.label}
                </span>
              </motion.div>
            ))}
          </div>

          {/* Sign-in card */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.45, ease: "easeOut" }
            }
            className="mt-8 w-full max-w-sm rounded-2xl border border-slate-200/70 bg-white p-7 shadow-lg shadow-slate-200/70 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/30"
          >
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold tracking-tight text-[#1E2A44] dark:text-white">
                Sign in
              </h2>
              <Logo size="sm" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Username
                <input
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F5F6FA] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#262B40] focus:ring-2 focus:ring-[#262B40]/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Password
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#F5F6FA] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#262B40] focus:ring-2 focus:ring-[#262B40]/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400"
                />
              </label>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
                >
                  {error}
                </div>
              )}

              <MotionButton
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[#262B40] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1E2336] disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                {submitting ? "Signing in..." : "Sign in"}
              </MotionButton>
            </form>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
