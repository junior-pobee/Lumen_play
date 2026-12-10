alter table public.direct_messages add column if not exists reply_to jsonb;

alter table public.creator_group_messages add column if not exists reply_to jsonb;
