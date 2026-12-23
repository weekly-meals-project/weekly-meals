// Helpers for the weekly calendar. Weeks start on Monday (requirements: "The week starts on Monday").

/** ISO date string "YYYY-MM-DD" in local time — the format stored in Firestore plannings. */
export const toISO = (date) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** Parses "YYYY-MM-DD" back into a local Date (no UTC shift). */
export const fromISO = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** A new Date shifted by n days, at midnight. */
export const addDays = (date, n) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);

/** Monday of the week containing `date` (0 = Sunday, so (day + 6) % 7 gives days since Monday). */
export const startOfWeek = (date) => addDays(date, -((date.getDay() + 6) % 7));

/** The seven ISO dates of the week starting on `start` (a Monday). */
export const weekDates = (start) => Array.from({ length: 7 }, (_, i) => toISO(addDays(start, i)));

/** "du 17 au 23 novembre 2025" style label used in the calendar header. */
export const weekLabel = (start) => {
  const end = addDays(start, 6);
  const sameMonth = start.getMonth() === end.getMonth();
  const sameYear = start.getFullYear() === end.getFullYear();
  const month = (d) => d.toLocaleDateString("fr-FR", { month: "long" });
  const dayA = start.getDate();
  const dayB = end.getDate();
  const from = sameMonth ? `${dayA}` : `${dayA} ${month(start)}`;
  const to = `${dayB} ${month(end)}${sameYear ? "" : " " + end.getFullYear()}`;
  return `Semaine du ${from} au ${to} ${start.getFullYear()}`;
};

export const isToday = (iso) => iso === toISO(new Date());
