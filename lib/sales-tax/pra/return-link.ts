import { capitalKey, numericPraRegistration } from "./capital-ledger";

/** Conservative legacy matching only; never silently link records. */
export const praRegistrationKey = numericPraRegistration;

export function praMonthBounds(year: number, month: number): { start: string; end: string } | null {
  if (!Number.isInteger(year) || year < 2020 || year > 9999 || !Number.isInteger(month) || month < 1 || month > 12) return null;
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const day = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { start, end: `${year}-${String(month).padStart(2, "0")}-${day}` };
}

export function canLinkPraDraft(input: {
  draftRegistration: string; profileRegistration: string;
  periodStart: string; periodEnd: string; year: number; month: number;
}): boolean {
  const a = praRegistrationKey(input.draftRegistration);
  const b = praRegistrationKey(input.profileRegistration);
  const bounds = praMonthBounds(input.year, input.month);
  return Boolean(a && b && a === b && capitalKey(input.draftRegistration) === capitalKey(input.profileRegistration) && bounds && input.periodStart === bounds.start && input.periodEnd === bounds.end);
}
