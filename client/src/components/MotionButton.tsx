import {
  motion,
  useReducedMotion,
  type HTMLMotionProps,
} from "framer-motion";

export function MotionButton({
  disabled,
  whileHover,
  whileTap,
  transition,
  ...props
}: HTMLMotionProps<"button">) {
  const prefersReducedMotion = useReducedMotion();
  const canAnimate = !prefersReducedMotion && !disabled;

  return (
    <motion.button
      disabled={disabled}
      whileHover={canAnimate ? (whileHover ?? { y: -2 }) : undefined}
      whileTap={canAnimate ? (whileTap ?? { scale: 0.98 }) : undefined}
      transition={transition ?? { type: "spring", stiffness: 450, damping: 28 }}
      {...props}
    />
  );
}
