create extension if not exists vector with schema extensions;

alter table public.animal_image_feature
  add column if not exists embedding_vector extensions.vector(64);

update public.animal_image_feature
set embedding_vector = replace(replace(embedding::text, '{', '['), '}', ']')::extensions.vector
where embedding_vector is null
  and coalesce(array_length(embedding, 1), 0) = 64;

create index if not exists animal_image_feature_embedding_v1_ivfflat_idx
  on public.animal_image_feature
  using ivfflat (embedding_vector extensions.vector_cosine_ops)
  with (lists = 100)
  where embedding_version = 1
    and embedding_vector is not null;

create or replace function public.match_animal_embeddings(
  p_query_embedding extensions.vector(64),
  p_match_count integer default 120,
  p_embedding_version integer default 1
)
returns table (
  animal_id integer,
  similarity real
)
language sql
security definer
set search_path = public, extensions
as $$
  select
    f.animal_id,
    (1 - (f.embedding_vector <=> p_query_embedding))::real as similarity
  from public.animal_image_feature f
  where f.embedding_version = p_embedding_version
    and f.embedding_vector is not null
  order by f.embedding_vector <=> p_query_embedding
  limit greatest(1, least(coalesce(p_match_count, 120), 500));
$$;

revoke all on function public.match_animal_embeddings(extensions.vector, integer, integer) from public;
grant execute on function public.match_animal_embeddings(extensions.vector, integer, integer) to service_role;
