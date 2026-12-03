import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const directory = path.join(root, "supabase", "migrations");
const db = new PGlite();

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
    as $fn$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $fn$;

    create schema storage;
    create table storage.buckets (
      id text primary key,
      name text not null unique,
      public boolean not null default false,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text not null references storage.buckets(id),
      name text not null,
      unique (bucket_id,name)
    );
  `);

  const migrations = (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort();
  assert.ok(migrations.length >= 7);
  for (const name of migrations) {
    const sql = await readFile(path.join(directory, name), "utf8");
    assert.ok(sql.trim(), name + " is empty");
    await db.exec(sql);
    process.stdout.write("PASS " + name + "\n");
  }

  const tables = await db.query("select count(*)::int as n from pg_tables where schemaname='public'");
  const secured = await db.query("select count(*)::int as n from pg_tables where schemaname='public' and rowsecurity");
  const policies = await db.query("select count(*)::int as n from pg_policies where schemaname='public'");
  const tableCount = Number(tables.rows[0].n);
  const securedCount = Number(secured.rows[0].n);
  const policyCount = Number(policies.rows[0].n);
  assert.ok(tableCount >= 50);
  assert.equal(securedCount, tableCount, "every public table must have RLS enabled");
  assert.ok(policyCount >= 70);

  const school = await db.query(
    "select id,slug,status from public.schools where slug='pincelmagico'"
  );
  assert.equal(school.rows.length, 1, "the canonical school tenant must be seeded");
  assert.equal(school.rows[0].status, "pilot");

  const stages = await db.query(
    "select count(*)::int as n from public.education_stages where school_id=$1",
    [school.rows[0].id]
  );
  assert.equal(Number(stages.rows[0].n), 13, "G2-G5 and grades 1-9 must be seeded as pilot stages");
  const activeStages = await db.query(
    "select count(*)::int as n from public.education_stages where school_id=$1 and is_active",
    [school.rows[0].id]
  );
  assert.equal(Number(activeStages.rows[0].n), 0, "pilot stages must remain inactive until the Direction approves them");

  const bucket = await db.query(
    "select public,file_size_limit,allowed_mime_types from storage.buckets where id='school-private-documents'"
  );
  assert.equal(bucket.rows.length, 1);
  assert.equal(bucket.rows[0].public, false, "school documents must never be public");
  assert.equal(Number(bucket.rows[0].file_size_limit), 26214400);
  assert.equal((await db.query(
    "select count(*)::int as n from pg_policies where schemaname='storage' and tablename='objects'"
  )).rows[0].n, 2);

  await db.query("insert into auth.users(id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')");
  await db.query(
    `insert into public.school_memberships(
      id,school_id,user_id,role,status,activated_at
    ) values (
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',$1,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','school_admin','active',now()
    )`,
    [school.rows[0].id]
  );

  const setupYear = "33333333-3333-4333-8333-333333333333";
  const setupClass = "44444444-4444-4444-8444-444444444444";
  const setupStage = await db.query(
    "select id from public.education_stages where school_id=$1 and code='g2'",
    [school.rows[0].id]
  );
  await db.query(
    "insert into public.academic_years(id,school_id,label,starts_on,ends_on,status) values ($1,$2,'Approval test','2026-01-01','2026-12-31','planned')",
    [setupYear,school.rows[0].id]
  );
  await assert.rejects(
    db.query(
      `insert into public.school_classes(id,school_id,academic_year_id,education_stage_id,name,section,shift,status)
       values ($1,$2,$3,$4,'Blocked class','A','morning','active')`,
      [setupClass,school.rows[0].id,setupYear,setupStage.rows[0].id]
    ),
    /explicitly approved by the school administrator/i
  );
  await db.query(
    `update public.education_stages
     set is_active=true,approved_by=$2,approved_at=now(),
         evaluation_policy=evaluation_policy || '{"requires_school_approval":false}'::jsonb
     where school_id=$1 and id=$3`,
    [school.rows[0].id,"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",setupStage.rows[0].id]
  );
  await db.query(
    `insert into public.school_classes(id,school_id,academic_year_id,education_stage_id,name,section,shift,status)
     values ($1,$2,$3,$4,'Approved class','A','morning','active')`,
    [setupClass,school.rows[0].id,setupYear,setupStage.rows[0].id]
  );
  process.stdout.write("PASS pilot stage must be approved before an active class can be created\\n");

  await db.exec("select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false); set role authenticated");
  const adminVisible = await db.query("select id from public.schools");
  assert.deepEqual(adminVisible.rows.map((row) => row.id), [school.rows[0].id]);
  const adminRole = await db.query(
    "select private.has_school_role($1,array['school_admin']) as allowed",
    [school.rows[0].id]
  );
  assert.equal(adminRole.rows[0].allowed, true);
  process.stdout.write("PASS active school membership and tenant RLS behavior\\n");

  await db.exec("reset role; select set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',false); set role authenticated");
  const unrelatedVisible = await db.query("select id from public.schools");
  assert.equal(unrelatedVisible.rows.length, 0, "an authenticated user without membership must see no school");
  process.stdout.write("PASS non-member sees no tenant rows\\n");

  await db.exec("reset role; select set_config('request.jwt.claim.sub','',false); set role authenticated");
  await assert.rejects(
    db.query(
      "select public.confirm_school_payment($1,$2,$3,'[]'::jsonb)",
      [school.rows[0].id,"dddddddd-dddd-4ddd-8ddd-dddddddddddd","eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"]
    ),
    /not authorized/i
  );
  process.stdout.write("PASS finance RPC denies missing authenticated actor\\n");

  let anonDenied = false;
  try {
    await db.exec("reset role; set role anon");
    await db.query("select * from public.schools");
  } catch {
    anonDenied = true;
  }
  assert.equal(anonDenied, true, "anonymous database role must not read schools");
  process.stdout.write("PASS anonymous access denied\\n");

  console.log(JSON.stringify({
    result: "PASS",
    migrations: migrations.length,
    publicTables: tableCount,
    rlsEnabled: securedCount,
    policies: policyCount,
    seededStages: Number(stages.rows[0].n),
    privateStorage: true,
    checks: ["DDL", "RLS coverage", "tenant membership", "non-member isolation", "finance RPC fail-closed", "anonymous denied"]
  }, null, 2));
} finally {
  await db.close();
}
