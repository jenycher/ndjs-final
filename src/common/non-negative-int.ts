/**
 * Строку query-параметра → неотрицательное целое.
 * Мусор и отрицательные → значение по умолчанию
 * (иначе mongo .skip(-2) валит запрос 500-й ошибкой).
 */
export function nonNegInt(value: string | undefined, dflt: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : dflt;
}
