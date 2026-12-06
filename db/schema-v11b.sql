-- Phase 10 section 16 (CRM): feedback, complaints, tickets and the communication log.
alter table support_tickets add column if not exists category text not null default 'complaint';
alter table support_tickets add column if not exists resolved_at timestamptz;
alter table reviews add column if not exists reply text;
alter table reviews add column if not exists replied_at timestamptz;
create index if not exists reviews_created_idx on reviews (created_at desc);
create index if not exists support_tickets_status_idx on support_tickets (status);
create index if not exists ticket_messages_ticket_idx on ticket_messages (ticket_id, created_at);
create index if not exists notifications_customer_idx on notifications (customer_id, created_at desc);

-- The ticket status set gains "in_progress": a ticket a staff member has picked up but
-- not yet resolved. The old check only allowed open/pending/resolved/closed.
alter table support_tickets drop constraint if exists support_tickets_status_check;
alter table support_tickets add constraint support_tickets_status_check
  check (status in ('open', 'pending', 'in_progress', 'resolved', 'closed'));
