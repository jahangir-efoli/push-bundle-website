/**
 * A small pulsing dot that draws the eye to one highlighted menu item (the
 * Recipe Contents link, "Is it for me?"). Decorative only — hidden from screen
 * readers — and the pulse is skipped for visitors who prefer reduced motion.
 */
export function AttentionDot() {
  return (
    <span aria-hidden="true" className="relative flex size-2 shrink-0">
      <span className="absolute inline-flex size-full rounded-full bg-accent opacity-75 motion-safe:animate-ping" />
      <span className="relative inline-flex size-2 rounded-full bg-accent" />
    </span>
  );
}
