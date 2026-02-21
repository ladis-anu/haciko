alter table if exists public.report_match_events
  drop constraint if exists report_match_events_event_name_check;

alter table if exists public.report_match_events
  add constraint report_match_events_event_name_check
  check (
    event_name in (
      'analysis_completed',
      'near_exact_shown',
      'match_opened',
      'report_continued',
      'report_submitted'
    )
  );
