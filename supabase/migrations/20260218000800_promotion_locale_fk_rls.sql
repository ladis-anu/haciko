-- Add locale column to listing_promotions for correct ad destination URLs
alter table public.listing_promotions
  add column if not exists locale text not null default 'cs';

-- Add foreign key constraint on user_id to prevent orphaned rows
alter table public.listing_promotions
  add constraint listing_promotions_user_id_fk
  foreign key (user_id) references auth.users(id) on delete cascade;

-- Explicitly deny all client-side access to service-role-only tables.
-- RLS is enabled but no policies exist, which implicitly denies access.
-- These explicit deny-all policies make the intent clear and guard against
-- accidental policy additions in the future.

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'stripe_webhook_events'
      and policyname = 'stripe_webhook_events_deny_all'
  ) then
    create policy stripe_webhook_events_deny_all
      on public.stripe_webhook_events
      for all
      using (false);
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'promotion_jobs'
      and policyname = 'promotion_jobs_deny_all'
  ) then
    create policy promotion_jobs_deny_all
      on public.promotion_jobs
      for all
      using (false);
  end if;
end
$$;
