export const TicketStatus = {
  OPEN: 'open',
  ASSIGNED: 'assigned',
  IN_PROGRESS: 'in_progress',
  PENDING: 'pending',
  RESOLVED: 'resolved',
  CLOSED: 'closed',
  CANCELLED: 'cancelled',
} as const;
export type TicketStatusCode = (typeof TicketStatus)[keyof typeof TicketStatus];

/** Work is still expected on the ticket (SLA clocks keep running). */
export const WORKING_STATUSES: TicketStatusCode[] = [
  TicketStatus.OPEN,
  TicketStatus.ASSIGNED,
  TicketStatus.IN_PROGRESS,
  TicketStatus.PENDING,
];

export const FINAL_STATUSES: TicketStatusCode[] = [
  TicketStatus.CLOSED,
  TicketStatus.CANCELLED,
];

/** Statuses from which `PATCH /status` may move a ticket (manual moves). */
export const MANUAL_TRANSITIONS: Record<string, TicketStatusCode[]> = {
  [TicketStatus.ASSIGNED]: [TicketStatus.IN_PROGRESS],
  [TicketStatus.IN_PROGRESS]: [TicketStatus.PENDING],
  [TicketStatus.PENDING]: [TicketStatus.IN_PROGRESS],
};
