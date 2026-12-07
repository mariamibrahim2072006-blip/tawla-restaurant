-- Phase 10 slice G: gift cards are a payment method of their own.
alter table payments drop constraint if exists payments_method_check;
alter table payments add constraint payments_method_check
  check (method in ('cash', 'card', 'wallet', 'online', 'loyalty', 'gift_card'));
