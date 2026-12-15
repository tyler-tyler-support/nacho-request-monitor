export interface ZendeskTicket {
  ticketId: string;
  subject: string;
  status: string;
  requester: string;
  organization: string | null;
  assignee: string;
  requested: string;
  requestedTimestamp: number;
  url: string;
  lastScraped: number;
}

export const ZENDESK_STATUS_ORDER = ['open', 'pending', 'hold', 'solved', 'closed'];
