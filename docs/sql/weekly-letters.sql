-- Isolated list. No joins to orders or bookshelf access. Apply once.
create table public.mm_letter_list (
 id uuid primary key default gen_random_uuid(),
 email text unique not null check(email=lower(trim(email)) and length(email)<=254),
 source text not null check(source in ('home','ebooks','weekly')),
 requested_at timestamptz not null default now(),
 confirmation_hash text unique,
 confirmed_at timestamptz,
 consent_version text not null default 'weekly-writing-v1',
 stop_token uuid unique not null default gen_random_uuid(),
 stopped_at timestamptz,
 last_issue date,
 issue_count integer not null default 0,
 last_download_at timestamptz
);
create table public.mm_letter_budget (
 day date primary key, requests integer not null default 0
);
alter table public.mm_letter_list enable row level security;
alter table public.mm_letter_budget enable row level security;
revoke all on public.mm_letter_list,public.mm_letter_budget from public,anon,authenticated;
grant select,insert,update,delete on public.mm_letter_list,public.mm_letter_budget to service_role;

create function public.mm_letter_request(addr text,origin_tag text,digest text)
returns text language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 perform pg_catalog.pg_advisory_xact_lock(82362643);
 if exists(select from public.mm_letter_list where email=addr and requested_at>now()-interval '10 minutes' and confirmation_hash is not null)
 then return 'recent'; end if;
 -- Keep a place for every outstanding confirmation, including re-subscriptions.
 if not exists(select from public.mm_letter_list where email=addr and
    ((confirmed_at is not null and stopped_at is null) or (confirmation_hash is not null and requested_at>now()-interval '7 days')))
 and (select count(*) from public.mm_letter_list where (confirmed_at is not null and stopped_at is null)
   or (confirmation_hash is not null and requested_at>now()-interval '7 days'))>=48
 then return 'capacity'; end if;
 insert into public.mm_letter_budget as b(day,requests) values(current_date,1)
 on conflict(day) do update set requests=b.requests+1
 where b.requests<20 returning requests into n;
 if n is null then return 'full'; end if;
 insert into public.mm_letter_list(email,source,confirmation_hash) values(addr,origin_tag,digest)
 on conflict(email) do update set requested_at=now(),confirmation_hash=digest,
 source=case when mm_letter_list.confirmed_at is null or mm_letter_list.stopped_at is not null then origin_tag else mm_letter_list.source end;
 return 'send';
end $$;
create function public.mm_letter_confirm(digest text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.mm_letter_list set
 confirmed_at=case when stopped_at is not null then now() else coalesce(confirmed_at,now()) end,
 stop_token=case when stopped_at is not null then gen_random_uuid() else stop_token end,
 stopped_at=null,last_download_at=now()
 where confirmation_hash=digest and requested_at>now()-interval '7 days';
 return found;
end $$;
revoke all on function public.mm_letter_request(text,text,text),public.mm_letter_confirm(text) from public,anon,authenticated;
grant execute on function public.mm_letter_request(text,text,text),public.mm_letter_confirm(text) to service_role;
