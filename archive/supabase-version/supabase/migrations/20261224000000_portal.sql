-- Kaizen ambassador portal: tables.
-- Everything lives in a private schema that the public API can't reach. Only the "api" function reads or writes it.
-- Dates are India-time text (2026-12-29 14:05:00), the same as people see in the portal.

create schema if not exists portal;

create table portal.settings (
  rid bigint generated always as identity primary key,
  key text not null default '',
  value text not null default '',
  about text not null default ''
);

create table portal.team (
  rid bigint generated always as identity primary key,
  email text not null default '',
  name text not null default '',
  role text not null default '',
  active text not null default '',
  hash text not null default '',
  reset_hash text not null default '',
  reset_at text not null default ''
);

create table portal.ambassadors (
  rid bigint generated always as identity primary key,
  id text not null default '',
  code text not null default '',
  name text not null default '',
  college text not null default '',
  year text not null default '',
  phone text not null default '',
  email text not null default '',
  instagram text not null default '',
  followers double precision,
  why text not null default '',
  status text not null default '',
  applied_at text not null default '',
  decided_at text not null default '',
  decided_by text not null default '',
  hash text not null default '',
  reset_hash text not null default '',
  reset_at text not null default ''
);

create table portal.registrations (
  rid bigint generated always as identity primary key,
  key text not null default '',
  competition text not null default '',
  name text not null default '',
  email text not null default '',
  phone text not null default '',
  college text not null default '',
  team text not null default '',
  size double precision,
  member_emails text not null default '',
  member_phones text not null default '',
  raw_code text not null default '',
  amb_id text not null default '',
  status text not null default '',
  flag text not null default '',
  suggest text not null default '',
  locked text not null default '',
  attended text not null default '',
  imported_at text not null default '',
  decided_by text not null default ''
);

create table portal.points_log (
  rid bigint generated always as identity primary key,
  at text not null default '',
  amb_id text not null default '',
  source text not null default '',
  ref text not null default '',
  points double precision,
  by text not null default '',
  note text not null default ''
);

create table portal.tasks (
  rid bigint generated always as identity primary key,
  id text not null default '',
  title text not null default '',
  type text not null default '',
  brief text not null default '',
  link text not null default '',
  opens text not null default '',
  due text not null default '',
  weekly text not null default '',
  points double precision,
  active text not null default ''
);

create table portal.submissions (
  rid bigint generated always as identity primary key,
  id text not null default '',
  amb_id text not null default '',
  task_id text not null default '',
  type text not null default '',
  link text not null default '',
  file_id text not null default '',
  file_hash text not null default '',
  note text not null default '',
  at text not null default '',
  day text not null default '',
  status text not null default '',
  score1 double precision,
  by1 text not null default '',
  score2 double precision,
  by2 text not null default '',
  points double precision,
  reason text not null default '',
  reviewed_at text not null default '',
  flag text not null default '',
  spot text not null default ''
);

create table portal.claims (
  rid bigint generated always as identity primary key,
  id text not null default '',
  amb_id text not null default '',
  email text not null default '',
  competition text not null default '',
  at text not null default '',
  status text not null default '',
  by text not null default '',
  reason text not null default ''
);

create table portal.kit (
  rid bigint generated always as identity primary key,
  id text not null default '',
  title text not null default '',
  kind text not null default '',
  url text not null default '',
  caption text not null default '',
  active text not null default ''
);

create table portal.notices (
  rid bigint generated always as identity primary key,
  id text not null default '',
  at text not null default '',
  text text not null default '',
  by text not null default ''
);

create table portal.limits (
  rid bigint generated always as identity primary key,
  key text not null default '',
  count double precision,
  until double precision
);

-- The portal checks these too. The database is the backstop.
create unique index on portal.settings (key);
create unique index on portal.team (email);
create unique index on portal.ambassadors (id);
create unique index on portal.ambassadors (email);
create unique index on portal.ambassadors (phone);
create unique index on portal.ambassadors (code) where code <> '';
create unique index on portal.registrations (key);
create unique index on portal.tasks (id);
create unique index on portal.submissions (id);
create unique index on portal.claims (id);
create unique index on portal.kit (id);
create unique index on portal.notices (id);
create unique index on portal.limits (key);
alter table portal.ambassadors add check (status in ('Applied', 'Active', 'Warned', 'Removed', 'Rejected'));
alter table portal.submissions add check (status in ('Pending', 'Second review', 'Approved', 'Rejected'));
alter table portal.registrations add check (status in ('Credited', 'No code', 'Flagged', 'Void'));
alter table portal.points_log alter column points set not null;

-- The points log only ever grows: corrections are new rows.
create function portal.keep_log() returns trigger language plpgsql as $$
begin raise exception 'points_log is append-only: add a correcting row instead'; end $$;
create trigger keep_log before update or delete on portal.points_log for each row execute function portal.keep_log();

-- No visitor or signed-in Supabase user may touch the tables. No policies means no access.
revoke all on schema portal from public, anon, authenticated;
revoke all on all tables in schema portal from public, anon, authenticated;

alter table portal.settings enable row level security;
alter table portal.team enable row level security;
alter table portal.ambassadors enable row level security;
alter table portal.registrations enable row level security;
alter table portal.points_log enable row level security;
alter table portal.tasks enable row level security;
alter table portal.submissions enable row level security;
alter table portal.claims enable row level security;
alter table portal.kit enable row level security;
alter table portal.notices enable row level security;
alter table portal.limits enable row level security;

insert into portal.tasks (id, title, type, brief, active) values
  ('T1', 'Share a Kaizen story', 'STORY', 'Post a story that tags @kaizen.iitd, then upload a screenshot the same day.', 'yes'),
  ('T2', 'Repost a Kaizen reel or post', 'REPOST', 'Share it to your own feed from a public account and paste the link.', 'yes'),
  ('T3', 'Make an original reel', 'REEL', 'Any format. Two reviewers score it on reach, quality and message.', 'yes'),
  ('T4', 'Share in a college group', 'GROUP', 'Upload a screenshot that shows the group name and member count.', 'yes'),
  ('T5', 'Bring in a society or NSS unit', 'PARTNER', 'Send us the contact person. The team lead calls to confirm.', 'yes');

-- Private bucket for proof screenshots.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('proofs', 'proofs', false, 6291456, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
