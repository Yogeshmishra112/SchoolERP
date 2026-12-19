import { z } from 'zod';

export const TICKET_KINDS = ['Bug', 'Feature Request', 'Data Correction', 'Training', 'Billing', 'Other'] as const;
export const TICKET_SEVERITIES = ['Low - Can wait', 'Medium - Affects some work', 'High - Blocks daily work', 'Critical - School cannot operate'] as const;

export const createTicketSchema = z.strictObject({
  kind: z.string().trim().min(1).max(40),
  module: z.string().trim().min(1).max(60),
  title: z.string().trim().min(5).max(200),
  severity: z.string().trim().min(1).max(60),
  screen: z.string().trim().max(500).optional(),
  text: z.string().trim().min(5).max(4000),
});
export type CreateTicketInput = z.infer<typeof createTicketSchema>;
