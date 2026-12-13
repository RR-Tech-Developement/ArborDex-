-- Optional public display of photographer email addresses.
alter table if exists public.photos
  add column if not exists show_email_publicly boolean not null default false;
