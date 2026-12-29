// Game nights are in Denver, wherever the viewer is
const format = (date: string | Date, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleDateString("en-US", { timeZone: "America/Denver", ...options });

export const weekday = (date: string) => format(date, { weekday: "short" });
export const monthName = (date: string) => format(date, { month: "short" });
export const dayOfMonth = (date: string) => format(date, { day: "numeric" });
export const longDate = (date: string) => format(date, { weekday: "long", month: "long", day: "numeric" });
export const shortDate = (date: string) => format(date, { weekday: "short", month: "short", day: "numeric" });
export const yearOf = (date: string) => format(date, { year: "numeric" });

const dayKey = (date: string | Date) => new Date(date).toLocaleDateString("en-CA", { timeZone: "America/Denver" });
export const isTodayOrLater = (date: string) => dayKey(date) >= dayKey(new Date());
export const hasStarted = (date: string) => Date.parse(date) < Date.now();

/** November, December and January */
export const isHolidaySeason = (now = new Date()) => ["Nov", "Dec", "Jan"].includes(format(now, { month: "short" }));
