-- Creates the local databases and the app user.
-- Run as the PostgreSQL admin user. The password is passed in from the command line
-- so it is never saved in this file or in Git:
--
--   psql -v app_password='YOUR_PASSWORD' -f backend/scripts/create-databases.sql
--
-- It is safe to run more than once. Anything that already exists is skipped.

-- App user. CREATEDB lets Prisma make its temporary "shadow" database for migrations.
SELECT format('CREATE ROLE commodity_app LOGIN CREATEDB PASSWORD %L', :'app_password')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'commodity_app')
\gexec

-- Development database
SELECT 'CREATE DATABASE commodity_marketplace OWNER commodity_app'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'commodity_marketplace')
\gexec

-- Test database (used by automated tests, never by the running app)
SELECT 'CREATE DATABASE commodity_marketplace_test OWNER commodity_app'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'commodity_marketplace_test')
\gexec
