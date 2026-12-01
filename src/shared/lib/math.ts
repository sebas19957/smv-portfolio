export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (x: number, min: number, max: number): number => Math.max(min, Math.min(max, x));
/** Two decimals: enough for CSS pixels and opacities, and float noise never reaches the DOM. */
export const round2 = (x: number): number => Math.round(x * 100) / 100;
