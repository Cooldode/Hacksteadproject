-- Removing a device or contact in Setup is synced as deleted = true (a real
-- DELETE would never reach other phones). The app hides deleted rows.
alter table public.backup_sources add column if not exists deleted boolean not null default false;
alter table public.contacts add column if not exists deleted boolean not null default false;
