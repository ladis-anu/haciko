alter table if exists public.animal
  add column if not exists additional_comment text;

comment on column public.animal.additional_comment is
  'Optional user-provided note with extra context about the animal.';
