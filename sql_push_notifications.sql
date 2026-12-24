-- ============================================================
-- إشعارات الموبايل (Web Push) — شغّل هذا الملف مرة واحدة في Supabase > SQL Editor
-- الأفضل: انسخ السكريبت الجاهز من داخل البرنامج (إشعارات الموبايل > إعداد الخادم)
-- فهو يضع رابط مشروعك والكلمة السرية تلقائيًا بدل علامتي الاستبدال في سطر الإدراج أدناه
-- ============================================================
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  label text,
  prefs jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "Owner manages push subscriptions" on public.push_subscriptions;
create policy "Owner manages push subscriptions" on public.push_subscriptions for all to authenticated
  using ((auth.jwt() ->> 'email') = 'ahmedyosf8910@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'ahmedyosf8910@gmail.com');

create table if not exists public.push_tasks (
  id text primary key,
  title text not null,
  due_at timestamptz not null,
  done boolean not null default false,
  sent boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.push_tasks enable row level security;
drop policy if exists "Owner manages push tasks" on public.push_tasks;
create policy "Owner manages push tasks" on public.push_tasks for all to authenticated
  using ((auth.jwt() ->> 'email') = 'ahmedyosf8910@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'ahmedyosf8910@gmail.com');

-- إعدادات داخلية (بلا سياسات = لا يقرأها إلا الخادم)
create table if not exists public.push_config (key text primary key, value text not null);
alter table public.push_config enable row level security;
insert into public.push_config (key, value) values ('fn_url', '__FN_URL__'), ('secret', '__SECRET__')
  on conflict (key) do update set value = excluded.value;

create or replace function public.push_notify(p_kind text, p_title text, p_body text, p_go text default 'home')
returns void language plpgsql security definer set search_path = public, extensions as $$
declare u text; s text;
begin
  select value into u from public.push_config where key = 'fn_url';
  select value into s from public.push_config where key = 'secret';
  if u is null or s is null then return; end if;
  perform net.http_post(
    url := u,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', s),
    body := jsonb_build_object('kind', p_kind, 'title', p_title, 'body', p_body, 'go', p_go)
  );
exception when others then null;
end $$;

-- 1) طلب جديد من المتجر الإلكتروني
create or replace function public.push_on_store_order() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.push_notify('orders', '🛍️ طلب جديد من المتجر',
    coalesce(new.customer_name, '') || ' — ' || coalesce(new.total::text, '0') || ' ج.م', 'storeOrders');
  return new;
end $$;
drop trigger if exists trg_push_store_order on public.store_orders;
create trigger trg_push_store_order after insert on public.store_orders
  for each row execute function public.push_on_store_order();

-- 2) تذكيرات المهام عند موعدها (تفحص كل دقيقة)
create or replace function public.push_due_tasks() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare r record;
begin
  for r in select id, title from public.push_tasks where not done and not sent and due_at <= now() loop
    perform public.push_notify('tasks', '⏰ تذكير: ' || r.title, '', 'pushcenter');
    update public.push_tasks set sent = true where id = r.id;
  end loop;
end $$;
do $$ begin perform cron.unschedule('push-due-tasks'); exception when others then null; end $$;
select cron.schedule('push-due-tasks', '* * * * *', 'select public.push_due_tasks()');

-- 3) رسائل واتساب الواردة — قالب: عدّل اسم الجدول والأعمدة حسب جدول رسائلك في مشروع واتساب ثم شغّله
-- create or replace function public.push_on_wa_message() returns trigger
-- language plpgsql security definer set search_path = public, extensions as $$
-- begin
--   if new.direction = 'in' then
--     perform public.push_notify('wa', '💬 رسالة واتساب جديدة', left(coalesce(new.body, ''), 120), 'home');
--   end if;
--   return new;
-- end $$;
-- drop trigger if exists trg_push_wa_message on public.wa_messages;
-- create trigger trg_push_wa_message after insert on public.wa_messages
--   for each row execute function public.push_on_wa_message();
