export const isStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const isWide = () => window.innerWidth >= 900;
export const EASE = "cubic-bezier(.22,.8,.24,1)";
