import { useState, type FormEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ApiError } from "../api";
import { AnimatedBackground } from "../components/AnimatedBackground";
import { Logo } from "../components/Logo";
import { MotionButton } from "../components/MotionButton";
import { useAppContext } from "../context/AppContext";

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
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-slate-50 px-4 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
        <AnimatedBackground />

        <MotionButton
          type="button"
          onClick={toggleDarkMode}
          className="fixed right-4 top-4 z-10 rounded-xl border border-slate-200 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-md transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-800"
          aria-pressed={darkMode}
        >
          {darkMode ? "Light mode" : "Dark mode"}
        </MotionButton>

        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            prefersReducedMotion ? { duration: 0 } : { duration: 0.3 }
          }
          className="dd-glass relative z-10 w-full max-w-md rounded-2xl border border-slate-200/80 p-8 shadow-sm dark:border-slate-800/80"
        >
          <div className="mb-6">
            <Logo subtitle="Reviewer sign in required" size="lg" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Reviewer username
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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
              className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
            >
              {submitting ? "Signing in..." : "Sign in"}
            </MotionButton>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
