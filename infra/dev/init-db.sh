#!/bin/bash
# Create per-service databases on first Postgres boot.
# Runs once — Postgres skips this script on subsequent starts because the
# data volume persists across container recreations.
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" <<-EOSQL
    CREATE DATABASE ress_license;
    CREATE DATABASE ress_training;
    CREATE DATABASE ress_portal;
EOSQL
