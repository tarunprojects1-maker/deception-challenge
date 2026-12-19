import { useId } from "react";

interface LogoProps {
  subtitle?: string;
  size?: "sm" | "lg";
}

export function Logo({ subtitle, size = "sm" }: LogoProps) {
  const gradientId = useId();
  const iconSize = size === "lg" ? "h-10 w-10" : "h-8 w-8";
  const titleSize = size === "lg" ? "text-xl" : "text-base";

  return (
    <div className="flex items-center gap-2.5">
      <svg
        className={`${iconSize} shrink-0 drop-shadow-sm`}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Decision Desk shield logo"
      >
        <defs>
          <linearGradient
            id={gradientId}
            x1="4"
            y1="2"
            x2="32"
            y2="34"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#7c3aed" />
          </linearGradient>
        </defs>
        <path
          d="M18 3L5.5 7.8V17.4C5.5 25.1 10.8 31.4 18 33.4C25.2 31.4 30.5 25.1 30.5 17.4V7.8L18 3Z"
          fill={`url(#${gradientId})`}
        />
        <path
          d="M12.75 18.25L16.3 21.8L23.5 14.2"
          stroke="#ffffff"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div>
        <div
          className={`${titleSize} font-bold leading-tight tracking-tight text-slate-900 dark:text-white`}
        >
          Decision Desk
        </div>
        {subtitle && (
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
