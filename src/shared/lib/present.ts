/** Non-null guard for `filter`: keeps every value but `null` and `undefined`, and narrows the type. */
export const present = <T>(value: T | null | undefined): value is T => value !== null && value !== undefined;
