-- شغّل هذا الملف مرة واحدة في Supabase > SQL Editor > New query.
-- ينشئ جدول إعدادات المتجر (بنرات الصور + أرقام التواصل + مواعيد الشغل).
-- القراءة متاحة لزوار المتجر، والتعديل لحساب صاحب المحل فقط.
create table if not exists public.store_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.store_settings enable row level security;
grant select on public.store_settings to anon, authenticated;
grant insert, update, delete on public.store_settings to authenticated;

drop policy if exists "Public can read store settings" on public.store_settings;
create policy "Public can read store settings" on public.store_settings
  for select to anon, authenticated using (true);

drop policy if exists "Owner manages store settings" on public.store_settings;
create policy "Owner manages store settings" on public.store_settings
  for all to authenticated
  using ((auth.jwt() ->> 'email') = 'ahmedyosf8910@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'ahmedyosf8910@gmail.com');
-- صور البنرات تُرفع إلى نفس مساحة صور المنتجات (store-product-images) الموجودة في store_schema.sql
