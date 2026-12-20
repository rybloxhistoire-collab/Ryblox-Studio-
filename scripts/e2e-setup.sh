#!/usr/bin/env bash
# Met en place un environnement de test de bout en bout SANS Supabase hébergé :
#   PostgreSQL local + stubs Supabase + migrations + PostgREST (moteur REST de Supabase).
# Produit $E2E_DIR/env.sh (hors du projet) à sourcer pour lancer Next.js contre cette instance.
#
# Prérequis : PostgreSQL 16 démarré, binaire PostgREST dans $POSTGREST_BIN.
# Usage : PG_SUPER_URL=postgres://postgres:test@localhost:5432/postgres \
#         POSTGREST_BIN=/chemin/postgrest bash scripts/e2e-setup.sh
set -euo pipefail

: "${PG_SUPER_URL:?Définir PG_SUPER_URL}"
: "${POSTGREST_BIN:?Définir POSTGREST_BIN}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${E2E_DIR:-/tmp/ryblox-e2e}"  # hors du projet : contient des secrets
DB=ryblox_e2e
API_PORT="${API_PORT:-3000}"      # PostgREST
PROXY_PORT="${PROXY_PORT:-3001}"  # proxy /rest/v1 (chemin public de Supabase)
DB_URL="${PG_SUPER_URL%/*}/$DB"
mkdir -p "$OUT"

echo "== Base $DB"
psql "$PG_SUPER_URL" -q -c "drop database if exists $DB with (force)"
psql "$PG_SUPER_URL" -q -c "create database $DB"
psql "$PG_SUPER_URL" -q -c "do \$\$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then
    create role authenticator login noinherit;
  end if; end \$\$;"
psql "$PG_SUPER_URL" -q -c "alter role authenticator password 'authpass'"

echo "== Stubs Supabase et migrations"
psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f "$ROOT/supabase/tests/00_supabase_stubs.sql"
psql "$DB_URL" -v ON_ERROR_STOP=1 -q -c "grant anon, authenticated, service_role to authenticator;"
for m in "$ROOT"/supabase/migrations/*.sql; do
  psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f "$m"
  echo "   $(basename "$m") ok"
done

echo "== Clés JWT (anon et service_role)"
JWT_SECRET="$(python3 -c 'import secrets;print(secrets.token_hex(32))')"
export JWT_SECRET
node - > "$OUT/keys.json" <<'EOF'
const { createHmac } = require('node:crypto');
const secret = process.env.JWT_SECRET;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sign = (role) => {
  const h = b64({ alg: 'HS256', typ: 'JWT' });
  const p = b64({ role, iss: 'e2e', exp: 4102444800 });
  return `${h}.${p}.${createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url')}`;
};
console.log(JSON.stringify({ anon: sign('anon'), service: sign('service_role') }));
EOF

echo "== Configuration PostgREST"
cat > "$OUT/postgrest.conf" <<EOF
db-uri = "postgres://authenticator:authpass@localhost:5432/$DB"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "$JWT_SECRET"
server-port = $API_PORT
EOF

KEYS="$(cat "$OUT/keys.json")"
cat > "$OUT/env.sh" <<EOF
export SUPABASE_URL=http://127.0.0.1:$PROXY_PORT
export SUPABASE_ANON_KEY=$(python3 -c "import json,sys;print(json.loads(sys.argv[1])['anon'])" "$KEYS")
export SUPABASE_SERVICE_ROLE_KEY=$(python3 -c "import json,sys;print(json.loads(sys.argv[1])['service'])" "$KEYS")
export VISITOR_SECRET=$(python3 -c 'import secrets;print(secrets.token_hex(32))')
export IP_HASH_SECRET=$(python3 -c 'import secrets;print(secrets.token_hex(32))')
export APP_ORIGIN=http://localhost:3100
EOF

echo "Environnement écrit dans $OUT/ (env.sh, postgrest.conf)."
echo "Démarrer PostgREST : $POSTGREST_BIN $OUT/postgrest.conf"
echo "Démarrer le proxy  : node scripts/e2e-rest-proxy.mjs"
