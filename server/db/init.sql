-- Run once as the PostgreSQL superuser, or as the owner on a hosted database.
-- Usage: psql ... -v owner_password=... -v app_password=... -f init.sql
--
-- Two users on purpose. The owner changes tables. The website connects as
-- peg_app, which owns nothing, so row security always applies to it.
CREATE ROLE peg_owner LOGIN PASSWORD :'owner_password';
CREATE ROLE peg_app LOGIN PASSWORD :'app_password';
CREATE DATABASE pegandhire OWNER peg_owner;
CREATE DATABASE pegandhire_test OWNER peg_owner;
