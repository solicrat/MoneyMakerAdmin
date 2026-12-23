begin;

-- Роль хранится вне публичного API. Назначает её владелец проекта.
create schema if not exists moneymaker_private;
revoke all on schema moneymaker_private from public, anon, authenticated;

create table if not exists moneymaker_private.admin_members (
    user_id uuid primary key references auth.users(id) on delete cascade,
    granted_at timestamptz not null default now()
);
create table if not exists moneymaker_private.admin_audit (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    actor_id uuid,
    action text not null,
    details jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);
create index if not exists mm_admin_audit_user_time on moneymaker_private.admin_audit(user_id, created_at desc);
alter table moneymaker_private.admin_members enable row level security;
alter table moneymaker_private.admin_audit enable row level security;
revoke all on all tables in schema moneymaker_private from public, anon, authenticated;

create or replace function public.mm_admin_access()
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from moneymaker_private.admin_members where user_id = auth.uid());
$$;

create or replace function moneymaker_private.require_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
    if not public.mm_admin_access() then
        raise exception 'Administrator access required' using errcode = '42501';
    end if;
end;
$$;

-- API специально возвращает только разрешённые поля, без паролей и токенов.
create or replace function public.mm_admin_students(p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform moneymaker_private.require_admin();
    return coalesce((select jsonb_agg(to_jsonb(row_data)) from (
        select p.user_id, p.username, p.first_name, p.last_name,
            coalesce(s.snapshot->'lessons', '[]'::jsonb) as lessons,
            exists(select 1 from moneymaker_private.admin_members m where m.user_id = p.user_id) as is_admin
        from public.account_profiles p
        left join public.user_profile_state s on s.user_id = p.user_id
        order by p.username, p.user_id limit 100 offset greatest(coalesce(p_offset, 0), 0)
    ) row_data), '[]'::jsonb);
end;
$$;

create or replace function public.mm_admin_student(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
    result jsonb;
    auth_events jsonb := '[]'::jsonb;
    app_events jsonb;
begin
    perform moneymaker_private.require_admin();
    select jsonb_build_object('profile', to_jsonb(p), 'email', u.email,
        'email_confirmed_at', u.email_confirmed_at, 'created_at', u.created_at,
        'last_sign_in_at', u.last_sign_in_at, 'version', s.version, 'snapshot', s.snapshot,
        'is_admin', exists(select 1 from moneymaker_private.admin_members m where m.user_id = u.id))
    into result from auth.users u join public.account_profiles p on p.user_id = u.id
    left join public.user_profile_state s on s.user_id = u.id where u.id = p_user_id;
    if result is null then raise exception 'Student not found' using errcode = 'P0002'; end if;
    select coalesce(jsonb_agg(to_jsonb(e) order by e.created_at desc), '[]'::jsonb) into app_events
    from (select a.created_at, a.action, a.details,
        coalesce(p.username, case when a.actor_id is null then 'Система' else 'Пользователь' end) as actor
        from moneymaker_private.admin_audit a left join public.account_profiles p on p.user_id = a.actor_id
        where a.user_id = p_user_id order by a.created_at desc limit 100) e;
    if to_regclass('auth.audit_log_entries') is not null then
        execute $query$select coalesce(jsonb_agg(to_jsonb(e) order by e.created_at desc), '[]'::jsonb) from (
            select a.created_at, a.payload->>'action' as action, '{}'::jsonb as details,
                coalesce(p.username, 'Пользователь') as actor
            from auth.audit_log_entries a left join public.account_profiles p on p.user_id::text = a.payload->>'actor_id'
            where a.payload->>'actor_id' = $1::text
                and a.payload->>'action' in ('login','logout','user_signedup','user_recovery_requested','user_updated','user_password_updated','user_confirmation_requested','user_confirmed','user_email_changed')
            order by a.created_at desc limit 50
        ) e$query$ into auth_events using p_user_id;
    end if;
    return result || jsonb_build_object('audit', app_events || auth_events);
end;
$$;

-- Редактирование профиля с проверкой исходных значений.
create or replace function public.mm_admin_update_profile(p_user_id uuid, p_expected jsonb, p_changes jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare current_data jsonb;
begin
    perform moneymaker_private.require_admin();
    select jsonb_build_object('username', username, 'first_name', first_name, 'last_name', last_name, 'bio', bio)
    into current_data from public.account_profiles where user_id = p_user_id for update;
    if current_data is null then raise exception 'Student not found' using errcode = 'P0002'; end if;
    if current_data is distinct from p_expected then raise exception 'PROFILE_CONFLICT' using errcode = '40001'; end if;
    if jsonb_typeof(p_changes) is distinct from 'object' or
       not (p_changes ?& array['username','first_name','last_name','bio']) or
       length(btrim(p_changes->>'first_name')) not between 1 and 60 or
       length(btrim(p_changes->>'last_name')) not between 1 and 60 or
       length(p_changes->>'bio') > 500 then
        raise exception 'Invalid profile data' using errcode = '22023';
    end if;
    update public.account_profiles set username = lower(btrim(p_changes->>'username')),
        first_name = btrim(p_changes->>'first_name'), last_name = btrim(p_changes->>'last_name'),
        bio = p_changes->>'bio' where user_id = p_user_id;
end;
$$;

-- Урок меняется атомарно в снимке Android. Все остальные поля остаются на месте.
create or replace function public.mm_admin_set_lesson(p_user_id uuid, p_lesson text, p_completed boolean, p_version uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare existing public.user_profile_state%rowtype;
    next_snapshot jsonb;
    next_version uuid := gen_random_uuid();
    lesson_list jsonb;
begin
    perform moneymaker_private.require_admin();
    if p_lesson is null or p_completed is null or p_lesson not in
        ('candles','orders','risk','trend','exchange','earnings','stock-news','spot','liquidity','btc-practice') then
        raise exception 'Invalid lesson' using errcode = '22023';
    end if;
    if not exists(select 1 from public.account_profiles where user_id = p_user_id) then
        raise exception 'Student not found' using errcode = 'P0002';
    end if;
    select * into existing from public.user_profile_state where user_id = p_user_id for update;
    if found then
        if existing.version is distinct from p_version then raise exception 'PROGRESS_CONFLICT' using errcode = '40001'; end if;
        next_snapshot := existing.snapshot;
    else
        if p_version is not null then raise exception 'PROGRESS_CONFLICT' using errcode = '40001'; end if;
        next_snapshot := '{"schema":1,"favorites":[],"fills":[],"lessons":[],"assets":{}}'::jsonb;
    end if;
    if next_snapshot->>'schema' is distinct from '1' then raise exception 'Unsupported snapshot schema' using errcode = '22023'; end if;
    lesson_list := coalesce(next_snapshot->'lessons', '[]'::jsonb);
    if jsonb_typeof(lesson_list) is distinct from 'array' then raise exception 'Invalid snapshot' using errcode = '22023'; end if;
    if (lesson_list ? p_lesson) = p_completed then return existing.version; end if;
    if p_completed then lesson_list := lesson_list || jsonb_build_array(p_lesson);
    else lesson_list := lesson_list - p_lesson; end if;
    next_snapshot := jsonb_set(next_snapshot, '{lessons}', lesson_list, true);
    if existing.user_id is null then
        insert into public.user_profile_state(user_id, version, snapshot) values(p_user_id, next_version, next_snapshot)
        on conflict (user_id) do nothing;
        if not found then raise exception 'PROGRESS_CONFLICT' using errcode = '40001'; end if;
    else
        update public.user_profile_state set version = next_version, snapshot = next_snapshot where user_id = p_user_id;
    end if;
    return next_version;
end;
$$;

-- Общие новости доступны для управления только через проверенную роль.
create or replace function public.mm_admin_news()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    perform moneymaker_private.require_admin();
    return coalesce((select jsonb_agg(to_jsonb(n)) from
        (select * from public.news_articles order by created_at desc, id desc limit 100) n), '[]'::jsonb);
end;
$$;

create or replace function public.mm_admin_save_news(p_id uuid, p_expected jsonb, p_article jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare current_row public.news_articles%rowtype;
    saved_id uuid;
begin
    perform moneymaker_private.require_admin();
    if p_id is not null then
        select * into current_row from public.news_articles where id = p_id for update;
        if not found or to_jsonb(current_row) is distinct from p_expected then
            raise exception 'NEWS_CONFLICT' using errcode = '40001';
        end if;
    end if;
    if p_id is null then
        insert into public.news_articles(title,summary,body,source,source_url,ticker,published_at)
        values(btrim(p_article->>'title'),coalesce(p_article->>'summary',''),p_article->>'body',
            coalesce(nullif(btrim(p_article->>'source'),''),'MoneyMaker'),nullif(p_article->>'source_url',''),
            nullif(p_article->>'ticker',''),(p_article->>'published_at')::timestamptz) returning id into saved_id;
    else
        update public.news_articles set title = btrim(p_article->>'title'), summary = coalesce(p_article->>'summary',''),
            body = p_article->>'body', source = coalesce(nullif(btrim(p_article->>'source'),''),'MoneyMaker'),
            source_url = nullif(p_article->>'source_url',''), ticker = nullif(p_article->>'ticker',''),
            published_at = (p_article->>'published_at')::timestamptz where id = p_id returning id into saved_id;
    end if;
    return saved_id;
end;
$$;

-- Журналируются значимые изменения. История паролей и содержимое заметок не записываются.
create or replace function moneymaker_private.audit_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    if (old.username,old.first_name,old.last_name,old.bio,old.avatar_jpeg) is distinct from
       (new.username,new.first_name,new.last_name,new.bio,new.avatar_jpeg) then
        insert into moneymaker_private.admin_audit(user_id,actor_id,action) values(new.user_id,auth.uid(),'profile.updated');
    end if;
    return new;
end;
$$;

create or replace function moneymaker_private.audit_state()
returns trigger language plpgsql security definer set search_path = '' as $$
declare before_snapshot jsonb := '{}'::jsonb;
    previous_lessons jsonb;
    next_lessons jsonb;
begin
    if tg_op = 'UPDATE' then before_snapshot := old.snapshot; end if;
    previous_lessons := coalesce(before_snapshot->'lessons','[]'::jsonb);
    next_lessons := coalesce(new.snapshot->'lessons','[]'::jsonb);
    if previous_lessons is distinct from next_lessons then
        insert into moneymaker_private.admin_audit(user_id,actor_id,action,details)
        values(new.user_id,auth.uid(),'lessons.changed',jsonb_build_object('before',previous_lessons,'after',next_lessons));
    end if;
    if coalesce(before_snapshot->'favorites','[]'::jsonb) is distinct from coalesce(new.snapshot->'favorites','[]'::jsonb) then
        insert into moneymaker_private.admin_audit(user_id,actor_id,action) values(new.user_id,auth.uid(),'favorites.changed');
    end if;
    if coalesce(before_snapshot->'fills','[]'::jsonb) is distinct from coalesce(new.snapshot->'fills','[]'::jsonb) then
        insert into moneymaker_private.admin_audit(user_id,actor_id,action) values(new.user_id,auth.uid(),'trades.changed');
    end if;
    return new;
end;
$$;

drop trigger if exists mm_audit_profile on public.account_profiles;
create trigger mm_audit_profile after update on public.account_profiles for each row execute function moneymaker_private.audit_profile();
drop trigger if exists mm_audit_state on public.user_profile_state;
create trigger mm_audit_state after insert or update on public.user_profile_state for each row execute function moneymaker_private.audit_state();

revoke all on function moneymaker_private.require_admin(), moneymaker_private.audit_profile(), moneymaker_private.audit_state() from public, anon, authenticated;
revoke all on function public.mm_admin_access(), public.mm_admin_students(integer), public.mm_admin_student(uuid), public.mm_admin_update_profile(uuid,jsonb,jsonb), public.mm_admin_set_lesson(uuid,text,boolean,uuid) from public, anon, authenticated;
grant execute on function public.mm_admin_access(), public.mm_admin_students(integer), public.mm_admin_student(uuid), public.mm_admin_update_profile(uuid,jsonb,jsonb), public.mm_admin_set_lesson(uuid,text,boolean,uuid) to authenticated;
revoke all on function public.mm_admin_news(), public.mm_admin_save_news(uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.mm_admin_news(), public.mm_admin_save_news(uuid,jsonb,jsonb) to authenticated;

commit;
