export type Role = "USER" | "ADMIN";

export type LeadStatus =
  | "NEW"
  | "CONTACTED"
  | "INTERESTED"
  | "MEETING"
  | "PROPOSAL"
  | "WON"
  | "LOST";

export type CallOutcome =
  | "NO_ANSWER"
  | "CONNECTED"
  | "INTERESTED"
  | "NOT_INTERESTED"
  | "CALLBACK";

export type FollowUpType = "CALL" | "EMAIL" | "LINKEDIN";

export type FollowUpStatus = "PENDING" | "COMPLETED" | "SKIPPED";

export type TaskPriority = "LOW" | "MEDIUM" | "HIGH";

export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE";

export type LinkedInActivityType =
  | "CONNECTION_REQUEST"
  | "MESSAGE"
  | "COMMENT"
  | "PROFILE_VIEW";

export type LinkedInActivityStatus =
  | "SENT"
  | "ACCEPTED"
  | "REPLIED"
  | "IGNORED"
  | "FAILED";

export type ActivityLogType =
  | "CALL"
  | "TASK"
  | "NOTE"
  | "LINKEDIN"
  | "EMAIL"
  | "FOLLOW_UP";
