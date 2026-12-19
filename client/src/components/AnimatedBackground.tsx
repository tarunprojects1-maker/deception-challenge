import { motion, useReducedMotion } from "framer-motion";

export function AnimatedBackground() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      className="dd-bg-layer pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Top-right coral glow blob (matches login glass style) */}
      <motion.svg
        viewBox="0 0 360 360"
        fill="none"
        className="dd-app-blob dd-app-blob-coral absolute -right-24 -top-24 h-72 w-72 md:h-[26rem] md:w-[26rem] lg:h-[32rem] lg:w-[32rem]"
        animate={
          prefersReducedMotion
            ? undefined
            : { x: [0, -90, 0], y: [0, 75, 0], scale: [0.95, 1.06, 0.95] }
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

      {/* Bottom-left lavender glow blob (matches login glass style) */}
      <motion.svg
        viewBox="0 0 360 360"
        fill="none"
        className="dd-app-blob dd-app-blob-lavender absolute -bottom-24 -left-24 h-72 w-72 md:h-[26rem] md:w-[26rem] lg:h-[32rem] lg:w-[32rem]"
        animate={
          prefersReducedMotion
            ? undefined
            : { x: [0, 95, 0], y: [0, -70, 0], scale: [1.05, 0.95, 1.05] }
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

      {/* Subtle center-top teal/indigo drift blob for extra depth behind glass */}
      <motion.svg
        viewBox="0 0 320 320"
        fill="none"
        className="dd-app-blob dd-app-blob-accent absolute left-[38%] top-[18%] h-56 w-56 md:h-80 md:w-80"
        animate={
          prefersReducedMotion
            ? undefined
            : { x: [0, 55, 0], y: [0, -45, 0], scale: [0.96, 1.06, 0.96] }
        }
        transition={
          prefersReducedMotion
            ? undefined
            : { duration: 22, repeat: Infinity, ease: "easeInOut" }
        }
      >
        <circle cx="160" cy="160" r="130" fill="#7C8BFF" />
      </motion.svg>
    </div>
  );
}
