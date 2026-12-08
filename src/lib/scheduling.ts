export interface AvailabilityWindow {
  day: number; // 0 = Sunday ... 6 = Saturday
  start: string; // "09:00"
  end: string; // "18:00"
}

export interface SchedulingConfig {
  durationMinutes: number;
  bufferMinutes: number;
  timezone: string;
  availability: AvailabilityWindow[];
}

function partsInZone(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour") === 24 ? 0 : get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

/** Converts a wall-clock time in a timezone to the corresponding UTC instant. */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const [hour, minute] = time.split(":").map(Number);
  const [year, month, day] = date.split("-").map(Number);
  const naive = Date.UTC(year, month - 1, day, hour || 0, minute || 0, 0);
  const asZone = partsInZone(new Date(naive), timeZone);
  const zoneAsUtc = Date.UTC(
    asZone.year,
    asZone.month - 1,
    asZone.day,
    asZone.hour,
    asZone.minute,
    asZone.second
  );
  return new Date(naive - (zoneAsUtc - naive));
}

export function formatInZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function weekdayForDate(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export interface TimeSlot {
  startsAt: Date;
  endsAt: Date;
  label: string;
}

export function generateSlots(
  config: SchedulingConfig,
  date: string,
  busy: Array<{ startsAt: Date; endsAt: Date }> = []
): TimeSlot[] {
  const weekday = weekdayForDate(date);
  const windows = config.availability.filter((window) => window.day === weekday);
  const slots: TimeSlot[] = [];
  const step = config.durationMinutes + config.bufferMinutes;
  const now = Date.now();

  for (const window of windows) {
    const [startHour, startMinute] = window.start.split(":").map(Number);
    const [endHour, endMinute] = window.end.split(":").map(Number);
    let cursor = (startHour || 0) * 60 + (startMinute || 0);
    const limit = (endHour || 0) * 60 + (endMinute || 0);

    while (cursor + config.durationMinutes <= limit) {
      const hour = Math.floor(cursor / 60);
      const minute = cursor % 60;
      const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
      const startsAt = zonedTimeToUtc(date, time, config.timezone);
      const endsAt = new Date(startsAt.getTime() + config.durationMinutes * 60_000);

      const overlaps = busy.some(
        (event) => startsAt < event.endsAt && endsAt > event.startsAt
      );
      if (startsAt.getTime() > now && !overlaps) {
        slots.push({
          startsAt,
          endsAt,
          label: new Intl.DateTimeFormat("en-IN", {
            timeZone: config.timezone,
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
          }).format(startsAt),
        });
      }
      cursor += step;
    }
  }

  return slots;
}

export const DEFAULT_AVAILABILITY: AvailabilityWindow[] = [
  { day: 1, start: "09:00", end: "18:00" },
  { day: 2, start: "09:00", end: "18:00" },
  { day: 3, start: "09:00", end: "18:00" },
  { day: 4, start: "09:00", end: "18:00" },
  { day: 5, start: "09:00", end: "18:00" },
];
