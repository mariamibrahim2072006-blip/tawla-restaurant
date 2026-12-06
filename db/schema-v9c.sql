-- Opening balances and daily closings are journal sources of their own.
alter table journal_entries drop constraint if exists journal_entries_source_check;
alter table journal_entries add constraint journal_entries_source_check
  check (source in ('sale', 'purchase', 'payroll', 'expense', 'refund', 'payment', 'manual', 'opening', 'closing'));
