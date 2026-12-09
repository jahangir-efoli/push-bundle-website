import { useId } from "react";

/**
 * The highlighted menu label ("Is it for me?", the Recipe Contents link): a
 * small sparkle and the text in the brand gradient, so it catches the eye while
 * still reading as an ordinary menu link — no pill, no motion.
 *
 * The gradient runs `--accent-foreground` → `--primary`, both of which already
 * switch per theme to colours that are readable on it (dark cyan → blue on the
 * light header, bright cyan → light blue on the dark one). The sparkle is
 * decorative and hidden from screen readers; the text is the accessible name.
 */
const GRADIENT = "linear-gradient(90deg, var(--accent-foreground), var(--primary))";

export function HighlightLabel({ children }: { children: React.ReactNode }) {
  const id = useId();
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5 shrink-0">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: "var(--accent-foreground)" }} />
            <stop offset="1" style={{ stopColor: "var(--primary)" }} />
          </linearGradient>
        </defs>
        <path
          fill={`url(#${id})`}
          d="M10 3.5l1.6 4.9a2 2 0 0 0 1.3 1.3l4.9 1.6-4.9 1.6a2 2 0 0 0-1.3 1.3L10 19.1l-1.6-4.9a2 2 0 0 0-1.3-1.3L2.2 11.3l4.9-1.6a2 2 0 0 0 1.3-1.3zM19 2l.7 2.1a1 1 0 0 0 .6.6l2.1.7-2.1.7a1 1 0 0 0-.6.6L19 8.8l-.7-2.1a1 1 0 0 0-.6-.6l-2.1-.7 2.1-.7a1 1 0 0 0 .6-.6z"
        />
      </svg>
      <span className="bg-clip-text text-transparent" style={{ backgroundImage: GRADIENT }}>
        {children}
      </span>
    </span>
  );
}
