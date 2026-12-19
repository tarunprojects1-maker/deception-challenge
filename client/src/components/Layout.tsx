import { useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { seedData } from "../api";
import { useAppContext } from "../context/AppContext";
import { AnimatedBackground } from "./AnimatedBackground";
import { Logo } from "./Logo";
import { MotionButton } from "./MotionButton";
import { ToastHost } from "./ToastHost";

interface NavItem {
  to: string;
  label: string;
  end: boolean;
  icon: ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  {
    to: "/",
    label: "Dashboard",
    end: true,
    icon: (
      <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
      </svg>
    ),
  },
  {
    to: "/new",
    label: "New case",
    end: false,
    icon: (
      <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
    ),
  },
  {
    to: "/batch",
    label: "Batch checking",
    end: false,
    icon: (
      <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <path d="M9 15l2 2 4-4" />
      </svg>
    ),
  },
  {
    to: "/queue",
    label: "Queue",
    end: false,
    icon: (
      <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="8" y1="6" x2="21" y2="6" />
        <line x1="8" y1="12" x2="21" y2="12" />
        <line x1="8" y1="18" x2="21" y2="18" />
        <line x1="3" y1="6" x2="3.01" y2="6" />
        <line x1="3" y1="12" x2="3.01" y2="12" />
        <line x1="3" y1="18" x2="3.01" y2="18" />
      </svg>
    ),
  },
  {
    to: "/lab",
    label: "Paired lab",
    end: false,
    icon: (
      <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="8" height="16" rx="1.5" />
        <rect x="13" y="4" width="8" height="16" rx="1.5" />
      </svg>
    ),
  },
  {
    to: "/library",
    label: "Data library",
    end: false,
    icon: (
      <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <ellipse cx="12" cy="5" rx="9" ry="3" />
        <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
        <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
      </svg>
    ),
  },
  {
    to: "/audit",
    label: "Audit log",
    end: false,
    icon: (
      <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <polyline points="12 7 12 12 15.5 14" />
      </svg>
    ),
  },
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
    <div className="relative min-h-screen transition-colors">
      <AnimatedBackground />

      <div className="relative z-10 flex min-h-screen flex-col md:flex-row">
        {/* Glass Sidebar (desktop md+) / Top bar (mobile <768px) */}
        <aside className="dd-panel z-20 m-3 mb-0 w-auto shrink-0 md:sticky md:top-4 md:m-4 md:flex md:h-[calc(100vh-2rem)] md:w-[272px] md:flex-col">
          <div className="flex items-center justify-between gap-3 px-4 py-4 md:block md:px-5 md:py-5">
            <Logo subtitle="Deception Challenge" />

            <MotionButton
              type="button"
              onClick={toggleDarkMode}
              className="dd-btn-secondary dd-sidebar-theme-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold md:hidden"
              aria-pressed={darkMode}
            >
              {darkMode ? "Light mode" : "Dark mode"}
            </MotionButton>
          </div>

          <nav
            aria-label="Primary navigation"
            className="flex gap-1.5 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:gap-1.5 md:overflow-visible md:px-3.5 md:pb-0"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = item.end
                ? location.pathname === item.to
                : location.pathname.startsWith(item.to);

              return (
                <motion.div
                  key={item.to}
                  whileHover={prefersReducedMotion ? undefined : { scale: 1.015 }}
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
                      className="dd-nav-active-pill absolute inset-0 rounded-[15px]"
                      aria-hidden="true"
                    />
                  )}
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={`relative z-10 flex items-center gap-3 whitespace-nowrap rounded-[15px] px-2 py-1.5 text-xs font-semibold transition-colors ${
                      isActive
                        ? "dd-text-primary dd-nav-link-active"
                        : "dd-text-muted dd-nav-link-inactive"
                    }`}
                  >
                    <span className="dd-icon-box">{item.icon}</span>
                    <span>{item.label}</span>
                  </NavLink>
                </motion.div>
              );
            })}
          </nav>

          <div className="flex flex-wrap items-center gap-2 px-4 py-3 md:flex-col md:items-stretch md:gap-2 md:p-4">
            {username && (
              <div className="dd-text-muted dd-signed-in-bar hidden rounded-xl bg-black/5 px-3 py-1.5 text-[11px] font-medium dark:bg-white/10 md:block">
                Signed in as{" "}
                <span className="dd-text-primary dd-signed-in-user font-mono font-semibold">
                  {username}
                </span>
              </div>
            )}

            <MotionButton
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="dd-btn-secondary dd-sidebar-seed-btn px-3.5 py-2 text-xs font-semibold disabled:opacity-60"
            >
              {seeding ? "Loading..." : "Load seed data"}
            </MotionButton>

            <MotionButton
              type="button"
              onClick={toggleDarkMode}
              className="dd-btn-secondary dd-sidebar-theme-btn hidden items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold md:inline-flex"
              aria-pressed={darkMode}
            >
              {darkMode ? "Light mode" : "Dark mode"}
            </MotionButton>

            <MotionButton
              type="button"
              onClick={signOut}
              className="dd-btn-secondary dd-sidebar-signout-btn px-3.5 py-2 text-xs font-semibold"
            >
              Sign out
            </MotionButton>
          </div>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>

      <ToastHost />
    </div>
  );
}
