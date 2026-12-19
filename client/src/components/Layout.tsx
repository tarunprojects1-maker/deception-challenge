import { useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { seedData } from "../api";
import { useAppContext } from "../context/AppContext";
import { MotionButton } from "./MotionButton";
import { ToastHost } from "./ToastHost";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", end: true },
  { to: "/new", label: "New case", end: false },
  { to: "/batch", label: "Batch checking", end: false },
  { to: "/queue", label: "Queue", end: false },
  { to: "/lab", label: "Paired lab", end: false },
  { to: "/library", label: "Data library", end: false },
  { to: "/audit", label: "Audit log", end: false },
];

export function Layout({ children }: { children: ReactNode }) {
  const {
    darkMode,
    toggleDarkMode,
    bumpDataVersion,
    pushToast,
    username,
    signOut,
  } = useAppContext();
  const [seeding, setSeeding] = useState(false);
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();

  async function handleSeed() {
    setSeeding(true);
    try {
      const response = await seedData();
      bumpDataVersion();
      pushToast(`Loaded ${response.seeded} seed cases into the store.`, "success");
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to load seed data.",
        "error",
      );
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className={darkMode ? "dark" : ""}>
      <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
        <div className="flex min-h-screen flex-col md:flex-row">
          {/* Sidebar (desktop md+) / Top bar (mobile <768px) */}
          <aside className="z-10 w-full shrink-0 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:sticky md:top-0 md:flex md:h-screen md:w-64 md:flex-col md:border-b-0 md:border-r">
            <div className="flex items-center justify-between gap-3 px-4 py-4 md:block md:px-5 md:py-6">
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 shadow-sm" />
                  <div>
                    <h1 className="text-base font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
                      Decision Desk
                    </h1>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Deception Challenge
                    </p>
                  </div>
                </div>
              </div>

              <MotionButton
                type="button"
                onClick={toggleDarkMode}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 md:hidden"
                aria-pressed={darkMode}
              >
                {darkMode ? "Light" : "Dark"}
              </MotionButton>
            </div>

            <nav
              aria-label="Primary navigation"
              className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:gap-1.5 md:overflow-visible md:px-4 md:pb-0"
            >
              {NAV_ITEMS.map((item) => {
                const isActive = item.end
                  ? location.pathname === item.to
                  : location.pathname.startsWith(item.to);

                return (
                  <motion.div
                    key={item.to}
                    whileHover={prefersReducedMotion ? undefined : { scale: 1.02 }}
                    transition={{ type: "spring", stiffness: 450, damping: 30 }}
                    className="relative"
                  >
                    {isActive && (
                      <motion.span
                        layoutId="sidebar-active-indicator"
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { type: "spring", stiffness: 380, damping: 32 }
                        }
                        className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 shadow-sm"
                        aria-hidden="true"
                      />
                    )}
                    <NavLink
                      to={item.to}
                      end={item.end}
                      className={`relative z-10 block whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                        isActive
                          ? "text-white"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      }`}
                    >
                      {item.label}
                    </NavLink>
                  </motion.div>
                );
              })}
            </nav>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-3 dark:border-slate-800 md:flex-col md:items-stretch md:gap-2.5 md:p-4">
              {username && (
                <div className="hidden rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300 md:block">
                  Signed in as{" "}
                  <span className="font-mono font-semibold">{username}</span>
                </div>
              )}

              <MotionButton
                type="button"
                onClick={handleSeed}
                disabled={seeding}
                className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:bg-indigo-900/70"
              >
                {seeding ? "Loading..." : "Load seed data"}
              </MotionButton>

              <MotionButton
                type="button"
                onClick={toggleDarkMode}
                className="hidden items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 md:inline-flex"
                aria-pressed={darkMode}
              >
                {darkMode ? "Light mode" : "Dark mode"}
              </MotionButton>

              <MotionButton
                type="button"
                onClick={signOut}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-200"
              >
                Sign out
              </MotionButton>
            </div>
          </aside>

          {/* Main Content */}
          <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
            <div className="mx-auto max-w-6xl">{children}</div>
          </main>
        </div>

        <ToastHost />
      </div>
    </div>
  );
}
