/** Fills `{key}` placeholders. Only keys present in `values` are replaced. */
export function fillTemplate(template: string, values: Readonly<Record<string, string | number>>): string {
  let result = template;
  for (const [key, value] of Object.entries(values)) result = result.replaceAll(`{${key}}`, String(value));
  return result;
}
