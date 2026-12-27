// Chrome has no Armenian date format and would fall back to the computer's own, often month first.
export function dateLocales(language: string): string[] {
  return [language, 'ru'];
}
