// Scénarios SQL sur un Postgres en mémoire (PGlite) : objets Supabase simulés, puis toute la chaîne
// de scripts du dépôt (schema, storage, triggers, realtime, migrations datées sauf 20261107190000).
import { PGlite } from "@electric-sql/pglite";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import fs from "node:fs";
import path from "node:path";

const SHIM = `
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE TABLE auth.users (id UUID PRIMARY KEY, email TEXT, raw_user_meta_data JSONB);
CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS
  $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.role() RETURNS TEXT LANGUAGE sql STABLE AS
  $$ SELECT NULLIF(current_setting('request.jwt.claim.role', true), '') $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO anon, authenticated, service_role;
CREATE SCHEMA storage;
GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
CREATE TABLE storage.buckets (id TEXT PRIMARY KEY, name TEXT, public BOOLEAN,
  file_size_limit BIGINT, allowed_mime_types TEXT[]);
CREATE TABLE storage.objects (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id TEXT,
  name TEXT, owner UUID);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION storage.foldername(name TEXT) RETURNS TEXT[] LANGUAGE sql IMMUTABLE AS
  $$ SELECT string_to_array(name, '/') $$;
CREATE PUBLICATION supabase_realtime;
`;

export async function freshDb(repo, { upTo } = {}) {
  const db = new PGlite({ extensions: { uuid_ossp, pgcrypto } });
  await db.exec(SHIM);
  const sb = path.join(repo, "supabase");
  const files = ["schema.sql", "storage.sql", "triggers.sql", "realtime.sql"].map((f) => path.join(sb, f));
  const migrations = fs
    .readdirSync(path.join(sb, "migrations"))
    .filter((f) => f.endsWith(".sql") && !f.startsWith("20261107190000"))
    .sort()
    .filter((f) => !upTo || f <= upTo);
  for (const f of migrations) files.push(path.join(sb, "migrations", f));
  for (const file of files) {
    try {
      await db.exec(fs.readFileSync(file, "utf8"));
    } catch (err) {
      throw new Error(`${path.basename(file)} : ${err.message}`);
    }
  }
  return { db, applied: files.map((f) => path.basename(f)) };
}

/** Exécute une requête comme un utilisateur (rôle + jeton), dans une transaction annulée si demandé. */
export async function as(db, who, sql, params = []) {
  const role = who === "anon" ? "anon" : who === "service" ? "service_role" : "authenticated";
  const sub = who && typeof who === "object" ? who.id : "";
  return db.transaction(async (tx) => {
    await tx.query(`SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', $2, true)`, [sub, role]);
    await tx.exec(`SET LOCAL ROLE ${role}`);
    return tx.query(sql, params);
  });
}

export async function newUser(db, role, extra = {}) {
  const id = crypto.randomUUID();
  await db.query(`INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1, $2, $3)`, [
    id,
    `${role}-${id.slice(0, 6)}@test.sn`,
    JSON.stringify({ role, nom: `${role} ${id.slice(0, 4)}`, telephone: "+221770000000", ...extra }),
  ]);
  return { id, role };
}
