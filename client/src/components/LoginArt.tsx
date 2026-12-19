import { motion, useReducedMotion } from "framer-motion";

export function LoginArt() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Top-right coral blob (#F28B7B at 85%, blur 40px), drifting 60–120px */}
      <motion.svg
        viewBox="0 0 360 360"
        fill="none"
        className="absolute -right-24 -top-20 h-64 w-64 md:-right-28 md:-top-24 md:h-[22rem] md:w-[22rem] lg:h-[28rem] lg:w-[28rem]"
        style={{ opacity: 0.85, filter: "blur(40px)" }}
        animate={
          prefersReducedMotion
            ? undefined
            : { x: [0, -90, 0], y: [0, 75, 0], scale: [0.95, 1.05, 0.95] }
        }
        transition={
          prefersReducedMotion
            ? undefined
            : { duration: 16, repeat: Infinity, ease: "easeInOut" }
        }
      >
        <path
          d="M204 22C264 16 322 64 338 124C354 184 330 256 278 296C226 336 146 348 92 310C38 272 10 184 32 122C54 60 144 28 204 22Z"
          fill="#F28B7B"
        />
      </motion.svg>

      {/* Bottom-left lavender blob (#C9C4F5 at 80%, blur 40px), drifting 60–120px */}
      <motion.svg
        viewBox="0 0 360 360"
        fill="none"
        className="absolute -bottom-24 -left-24 h-64 w-64 md:-bottom-28 md:-left-24 md:h-[22rem] md:w-[22rem] lg:h-[28rem] lg:w-[28rem]"
        style={{ opacity: 0.8, filter: "blur(40px)" }}
        animate={
          prefersReducedMotion
            ? undefined
            : { x: [0, 100, 0], y: [0, -70, 0], scale: [1.05, 0.95, 1.05] }
        }
        transition={
          prefersReducedMotion
            ? undefined
            : { duration: 20, repeat: Infinity, ease: "easeInOut" }
        }
      >
        <path
          d="M158 28C222 18 286 58 318 118C350 178 342 258 292 302C242 346 150 354 90 314C30 274 6 186 28 124C50 62 94 38 158 28Z"
          fill="#C9C4F5"
        />
      </motion.svg>

      {/* Top-left thin yellow ellipse outline */}
      <svg
        viewBox="0 0 180 120"
        fill="none"
        className="absolute left-6 top-10 h-16 w-24 opacity-90 dark:opacity-65 md:left-16 md:top-16 md:h-24 md:w-36"
      >
        <ellipse
          cx="90"
          cy="60"
          rx="74"
          ry="40"
          transform="rotate(-14 90 60)"
          stroke="#F3C04E"
          strokeWidth="3"
        />
      </svg>

      {/* Bottom-right dot-grid pattern */}
      <svg
        viewBox="0 0 120 120"
        fill="none"
        className="absolute bottom-6 right-6 h-20 w-20 opacity-65 dark:opacity-35 md:bottom-12 md:right-14 md:h-28 md:w-28"
      >
        <defs>
          <pattern
            id="dd-login-dots"
            x="0"
            y="0"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="4" cy="4" r="2.2" fill="#94A3B8" />
          </pattern>
        </defs>
        <rect width="120" height="120" fill="url(#dd-login-dots)" />
      </svg>
    </div>
  );
}
