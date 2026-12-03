import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const db = new PGlite();
const school = "f43ad7c9-6e5e-4d0a-a103-12d646beb6f0";
const admin = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const secretary = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const yearA = "30000000-0000-4000-8000-000000000021";
const yearB = "30000000-0000-4000-8000-000000000022";

async function actor(userId) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
  await db.exec("set role authenticated");
}

async function createYear(id, label, start, end) {
  await db.query(
    "insert into public.academic_years(id,school_id,label,starts_on,ends_on,status) values ($1,$2,$3,$4,$5,'planned')",
    [id,school,label,start,end],
  );
}

async function addTerm(yearId,label,type,start,end) {
  return db.query(
    "select public.create_school_academic_term($1,$2,$3,$4,$5::date,$6::date) as term_id",
    [school,yearId,label,type,start,end],
  );
}

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable
    as $fn$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $fn$;
    create schema storage;
    create table storage.buckets(
      id text primary key,name text unique,public boolean default false,
      file_size_limit bigint,allowed_mime_types text[]
    );
    create table storage.objects(
      id uuid primary key default gen_random_uuid(),
      bucket_id text references storage.buckets(id),
      name text,unique(bucket_id,name)
    );
  `);

  const migrationsDir = path.join(root,"supabase","migrations");
  const migrations = (await readdir(migrationsDir))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  for (const migration of migrations) {
    await db.exec(await readFile(path.join(migrationsDir,migration),"utf8"));
  }

  await db.query(
    "insert into auth.users(id) values ($1),($2)",
    [admin,secretary],
  );
  await db.query(
    `insert into public.school_memberships(
      id,school_id,user_id,role,status,activated_at
    ) values
      ('80000000-0000-4000-8000-000000000021',$1,$2,'school_admin','active',now()),
      ('80000000-0000-4000-8000-000000000022',$1,$3,'secretary','active',now())`,
    [school,admin,secretary],
  );

  await createYear(yearA,"2027","2027-01-01","2027-12-31");
  await createYear(yearB,"2028","2028-01-01","2028-12-31");
  await actor(admin);

  await assert.rejects(
    db.query("select public.open_school_academic_year($1,$2)",[school,yearA]),
    /At least one academic term must be configured/i,
  );
  console.log("PASS a planned year cannot open without academic terms");

  const first = await addTerm(yearA,"1º bimestre","bimester","2027-01-10","2027-03-31");
  assert.ok(first.rows[0].term_id);
  const second = await addTerm(yearA,"2º bimestre","bimester","2027-04-01","2027-06-30");
  assert.ok(second.rows[0].term_id);

  const terms = await db.query(
    "select sequence_order,status from public.academic_terms where school_id=$1 and academic_year_id=$2 order by sequence_order",
    [school,yearA],
  );
  assert.deepEqual(terms.rows.map((row) => Number(row.sequence_order)),[1,2]);
  assert.deepEqual(terms.rows.map((row) => row.status),["planned","planned"]);
  console.log("PASS academic terms are created in canonical sequence");

  await assert.rejects(
    addTerm(yearA,"Overlap","custom","2027-03-30","2027-04-15"),
    /cannot overlap another term/i,
  );
  await assert.rejects(
    addTerm(yearA,"Outside","custom","2026-12-31","2027-01-02"),
    /must fit inside the academic year/i,
  );
  console.log("PASS overlapping and out-of-year terms are rejected");

  await actor(secretary);
  await assert.rejects(
    addTerm(yearB,"Annual","annual","2028-01-01","2028-12-31"),
    /Only an active school administrator/i,
  );
  console.log("PASS Secretariat cannot write the academic calendar");

  await actor(admin);
  const opened = await db.query(
    "select public.open_school_academic_year($1,$2) as academic_year_id",
    [school,yearA],
  );
  assert.equal(opened.rows[0].academic_year_id,yearA);
  const openedYear = await db.query(
    "select status from public.academic_years where school_id=$1 and id=$2",
    [school,yearA],
  );
  const openedTerms = await db.query(
    "select count(*)::int as n from public.academic_terms where school_id=$1 and academic_year_id=$2 and status='open'",
    [school,yearA],
  );
  assert.equal(openedYear.rows[0].status,"open");
  assert.equal(Number(openedTerms.rows[0].n),2);
  console.log("PASS opening a year activates its configured terms atomically");

  await assert.rejects(
    addTerm(yearA,"Late term","custom","2027-07-01","2027-07-30"),
    /planned academic year/i,
  );
  await assert.rejects(
    db.query("select public.open_school_academic_year($1,$2)",[school,yearA]),
    /Only a planned academic year can be opened/i,
  );
  console.log("PASS an opened year cannot be modified or opened twice");

  await addTerm(yearB,"Ano letivo","annual","2028-01-01","2028-12-31");
  await assert.rejects(
    addTerm(yearB,"Extra period","custom","2028-01-01","2028-02-01"),
    /annual term/i,
  );
  console.log("PASS an annual term must be exclusive for its academic year");

  console.log(JSON.stringify({
    result:"PASS",
    scenarios:[
      "planned year blocked without periods",
      "term sequence",
      "overlap and year-boundary validation",
      "secretary least privilege",
      "atomic year and term opening",
      "opened year immutability",
      "annual term exclusivity",
    ],
  },null,2));
} finally {
  await db.close();
}
