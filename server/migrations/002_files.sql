-- Screenshots, for hosts without a disk of their own.
create table portal.files (
  name text primary key,
  bytes bytea not null,
  at timestamptz not null default now()
);
