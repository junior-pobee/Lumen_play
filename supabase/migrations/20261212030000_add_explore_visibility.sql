alter table public.profiles add column if not exists is_explore_visible boolean not null default true;

update public.profiles set is_explore_visible = true where is_explore_visible is null;
