-- Reading the team's answers marks only the answers that were shown.
--
-- `platform_mark_feedback_seen()` marks every unread answer on the account as
-- read. The app calls it once "Your messages" has been on screen, so an answer
-- that arrived (or was edited) between the list being drawn and that call was
-- marked read without ever being seen, and its badge never appeared.
--
-- This adds an overload that takes the ids the list showed and the newest
-- answer time it showed: only those rows, and only if their answer hasn't
-- changed since, are marked. The old function stays for app versions still
-- running it. Additive and safe to re-run.
create or replace function public.platform_mark_feedback_seen(p_ids uuid[], p_through timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  n int;
begin
  if uid is null then
    raise exception 'platform:unauthorized' using detail = 'Sign in first.';
  end if;
  if p_through is null or coalesce(cardinality(p_ids), 0) = 0 then
    return jsonb_build_object('marked', 0);
  end if;
  if cardinality(p_ids) > 100 then
    raise exception 'platform:invalid' using detail = 'Too many messages at once.';
  end if;
  update public.platform_feedback set response_seen_at = now()
   where user_id = uid
     and id = any(p_ids)
     and response is not null
     and response_at <= p_through
     and (response_seen_at is null or response_seen_at < response_at);
  get diagnostics n = row_count;
  return jsonb_build_object('marked', n);
end
$$;

revoke all on function public.platform_mark_feedback_seen(uuid[], timestamptz) from public, anon, authenticated;
grant execute on function public.platform_mark_feedback_seen(uuid[], timestamptz) to authenticated;
