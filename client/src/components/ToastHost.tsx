import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useAppContext, type ToastTone } from "../context/AppContext";

const TONE_CLASSES: Record<ToastTone, string> = {
  success:
    "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100",
  error:
    "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-100",
  info: "border-indigo-200 bg-white text-slate-900 dark:border-indigo-800 dark:bg-slate-900 dark:text-slate-100",
};

export function ToastHost() {
  const { toasts, dismissToast } = useAppContext();
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout={!prefersReducedMotion}
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, x: 56, scale: 0.98 }
            }
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, x: 40, scale: 0.97 }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 380, damping: 30 }
            }
            className={`pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium shadow-lg ${TONE_CLASSES[toast.tone]}`}
          >
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded-lg px-1.5 py-0.5 text-[11px] opacity-70 transition hover:opacity-100"
              aria-label="Dismiss notification"
            >
              Close
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
