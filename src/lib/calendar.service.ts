export interface SchedulingLink {
  id: string;
  leadId: string;
  calendarId: string;
  url: string;
  minDuration: number; // minutes
  maxDuration: number; // minutes
  availableSlots: string[]; // ISO date strings
  createdAt: string;
  updatedAt: string;
}

export interface AvailabilitySlot {
  start: string; // ISO datetime
  end: string; // ISO datetime
  busy: boolean;
}

/**
 * Calendar integration service for Google and Microsoft Graph.
 * OAuth tokens are stored encrypted in IntegrationAccount records.
 * Scheduling links and meeting booking are managed via SchedulingLink + Booking.
 */
export function createSchedulingLink(
  leadId: string,
  options: {
    calendarId?: string;
    minDuration?: number;
    maxDuration?: number;
    timeZone?: string;
    title?: string;
    description?: string;
  }
): Promise<SchedulingLink> {
  // TODO: Implement when Google Calendar OAuth is configured
  throw new Error("Scheduling not configured - implement in src/lib/calendar.service.ts");
}

/**
 * Get availability slots from the user's calendar.
 * Returns ISO datetime string slots formatted as "start/end".
 */
export function getAvailability(
  calendarId: string,
  timeZone: string,
  minDuration: number,
  maxDuration: number
): Promise<string[]> {
  // TODO: Implement when calendar integration is configured
  throw new Error("Calendar availability not configured - implement in src/lib/calendar.service.ts");
}

/**
 * Create a calendar event/meeting.
 * Auto-logs the meeting to the lead record when completed.
 */
export function createEvent(
  leadId: string,
  options: {
    title: string;
    description: string;
    start: string; // ISO datetime
    end: string; // ISO datetime
    location?: string;
    conferenceId?: string; // For video conferencing (Zoom/Teams ID)
  }
): Promise<any> {
  // TODO: Implement when calendar integration is configured
  throw new Error("Calendar event creation not configured - implement in src/lib/calendar.service.ts");
}
