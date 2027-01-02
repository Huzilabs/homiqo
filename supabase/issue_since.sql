-- 2027-01-02: owner: delivery issues open more than 3 days move to their own "Issues 3+ days" tab.
-- postex_attempt_at is the LATEST failed attempt (each sync moves it), so issue_since keeps when the issue began:
-- set when postex_attempt_reason first appears, cleared when it goes away (delivered / back on the way).
-- Backfill: open issues get postex_attempt_at (the earliest date we still have).

alter table public.orders add column if not exists issue_since timestamptz;

create or replace function private.orders_issue_since() returns trigger language plpgsql as $$
begin
  if new.postex_attempt_reason is null then
    new.issue_since := null;
  elsif new.issue_since is null or (tg_op = 'UPDATE' and old.postex_attempt_reason is null) then
    new.issue_since := coalesce(new.postex_attempt_at, now());
  end if;
  return new;
end $$;

drop trigger if exists orders_issue_since on public.orders;
create trigger orders_issue_since before insert or update of postex_attempt_reason, postex_attempt_at, issue_since
  on public.orders for each row execute function private.orders_issue_since();

update public.orders set issue_since = postex_attempt_at
 where postex_attempt_reason is not null and issue_since is null;

create index if not exists orders_issue_since_idx on public.orders (issue_since) where postex_attempt_reason is not null;
