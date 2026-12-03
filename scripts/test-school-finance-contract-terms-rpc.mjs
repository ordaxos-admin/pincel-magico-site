import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const db = new PGlite();
const director = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const finance = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const secretary = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const student = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const plan = "22222222-3333-4333-8333-222222222221";

async function actor(userId) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
  await db.exec("set role authenticated");
}

async function setup() {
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
      bucket_id text references storage.buckets(id),name text,
      unique(bucket_id,name)
    );
  `);
  const dir = path.join(root, "supabase", "migrations");
  for (const name of (await readdir(dir)).filter((x) => x.endsWith(".sql")).sort()) {
    await db.exec(await readFile(path.join(dir, name), "utf8"));
  }
}

try {
  await setup();
  const school = (await db.query(
    "select id from public.schools where slug='pincelmagico'",
  )).rows[0].id;

  await db.query(
    "insert into auth.users(id) values ($1),($2),($3)",
    [director,finance,secretary],
  );
  await db.query(
    "insert into public.school_memberships(id,school_id,user_id,role,status,activated_at) values " +
    "('99999999-aaaa-4aaa-8aaa-999999999991',$1,$2,'school_admin','active',now())," +
    "('99999999-aaaa-4aaa-8aaa-999999999992',$1,$3,'finance','active',now())," +
    "('99999999-aaaa-4aaa-8aaa-999999999993',$1,$4,'secretary','active',now())",
    [school,director,finance,secretary],
  );

  const stage = (await db.query(
    "select id from public.education_stages where school_id=$1 and code='ef_1'",
    [school],
  )).rows[0].id;
  await db.query(
    "insert into public.students(id,school_id,full_name,education_stage_id,record_status) values ($1,$2,'Estudante com contrato versionado',$3,'active')",
    [student,school,stage],
  );
  await db.query(
    `insert into public.billing_plans(
      id,school_id,student_id,contract_number,description,monthly_amount,discount_amount,
      due_day,starts_on,billing_frequency,status,approved_by,approved_at
    ) values ($1,$2,$3,'TERM-001','Mensalidade base',500,0,10,'2026-01-01',
      'monthly','active',$4,now())`,
    [plan,school,student,director],
  );

  await actor(finance);
  await assert.rejects(
    db.query(
      "select public.schedule_school_billing_plan_terms($1,$2,'2027-01-01','Mensalidade reajustada',550,50,15,'Reajuste anual solicitado')",
      [school,plan],
    ),
    /Only school management/i,
  );
  console.log("PASS Finance cannot change approved contract terms");

  await actor(secretary);
  await assert.rejects(
    db.query(
      "select public.schedule_school_billing_plan_terms($1,$2,'2027-01-01','Mensalidade reajustada',550,50,15,'Reajuste anual solicitado')",
      [school,plan],
    ),
    /Only school management/i,
  );
  assert.equal((await db.query(
    "select count(*)::integer as n from public.billing_plan_term_versions where school_id=$1",
    [school],
  )).rows[0].n,0);
  console.log("PASS Secretariat cannot change or read contract term versions");

  await actor(director);
  const januaryVersion = (await db.query(
    "select public.schedule_school_billing_plan_terms($1,$2,'2027-01-01','Mensalidade reajustada 2027',550,50,15,'Reajuste anual aprovado pela Direção') as id",
    [school,plan],
  )).rows[0].id;
  const marchVersion = (await db.query(
    "select public.schedule_school_billing_plan_terms($1,$2,'2027-03-01','Mensalidade com bolsa ampliada',600,100,20,'Nova condição aprovada pela Direção') as id",
    [school,plan],
  )).rows[0].id;
  assert.ok(januaryVersion);
  assert.ok(marchVersion);
  console.log("PASS Direction schedules multiple complete term versions for future competences");

  const versions = await db.query(
    `select effective_on,description,monthly_amount,discount_amount,due_day,
      previous_description,previous_monthly_amount,previous_discount_amount,previous_due_day
     from public.billing_plan_term_versions
     where school_id=$1 and billing_plan_id=$2 order by effective_on`,
    [school,plan],
  );
  assert.deepEqual(versions.rows.map((row)=>[
    row.effective_on.toISOString().slice(0,10),row.description,Number(row.monthly_amount),Number(row.discount_amount),row.due_day,
    row.previous_description,Number(row.previous_monthly_amount),Number(row.previous_discount_amount),row.previous_due_day,
  ]),[
    ["2027-01-01","Mensalidade reajustada 2027",550,50,15,"Mensalidade base",500,0,10],
    ["2027-03-01","Mensalidade com bolsa ampliada",600,100,20,"Mensalidade reajustada 2027",550,50,15],
  ]);
  console.log("PASS each version stores the previous full terms and the new terms as an immutable snapshot");
  await assert.rejects(
    db.query(
      "select public.schedule_school_billing_plan_terms($1,$2,'2027-02-01','Versão fora de ordem',575,75,17,'Tentativa de inserir competência anterior')",
      [school,plan],
    ),
    /chronological competence order/i,
  );
  console.log("PASS a new version cannot be inserted before an already scheduled later competence");

  await assert.rejects(
    db.query(
      "select public.schedule_school_billing_plan_terms($1,$2,'2027-03-01','Outra versão',560,60,16,'Tentativa de duplicar competência')",
      [school,plan],
    ),
    /duplicate key|unique constraint/i,
  );
  await assert.rejects(
    db.query(
      "select public.schedule_school_billing_plan_terms($1,$2,'2026-12-01','Mudança retroativa',550,50,15,'Tentativa retroativa')",
      [school,plan],
    ),
    /future competence/i,
  );
  await assert.rejects(
    db.query(
      "select public.schedule_school_billing_plan_terms($1,$2,'2027-02-15','Mudança no meio do mês',550,50,15,'Data não mensal')",
      [school,plan],
    ),
    /future competence/i,
  );
  await assert.rejects(
    db.query(
      "select public.schedule_school_billing_plan_terms($1,$2,'2027-04-01','Desconto inválido',550,550,15,'Desconto maior que o preço')",
      [school,plan],
    ),
    /future competence/i,
  );
  await assert.rejects(
    db.query(
      "select public.schedule_school_billing_plan_terms($1,$2,'2027-05-01','Mensalidade com bolsa ampliada',600,100,20,'Sem alteração real de condições')",
      [school,plan],
    ),
    /identical to the terms/i,
  );
  console.log("PASS duplicate, retroactive, mid-month, invalid-discount and no-op changes are rejected");

  const futureCharge = "33333333-4444-4444-8444-333333333331";
  await db.exec("reset role");
  await db.query(
    `insert into public.receivable_charges(
      id,school_id,student_id,billing_plan_id,reference_code,competence,description,
      charge_type,gross_amount,discount_amount,due_on,status,issued_at,created_by
    ) values ($1,$2,$3,$4,'TERM-FUTURE-APR','2027-04-01','Cobrança futura já emitida',
      'tuition',600,100,'2027-04-20','issued',now(),$5)`,
    [futureCharge,school,student,plan,director],
  );
  await assert.rejects(
    db.query(
      "select public.schedule_school_billing_plan_terms($1,$2,'2027-04-01','Novo contrato abril',650,100,25,'Reajuste após cobrança futura emitida')",
      [school,plan],
    ),
    /charge record already exists/i,
  );
  console.log("PASS an issued charge for the target or later competence blocks contract amendment");

  await actor(director);
  // Emit the base competence and then each changed competence. The previous charge remains untouched.
  const dec = (await db.query(
    "select public.generate_school_monthly_charges($1,'2026-12-01') as created",
    [school],
  )).rows[0].created;
  const jan = (await db.query(
    "select public.generate_school_monthly_charges($1,'2027-01-01') as created",
    [school],
  )).rows[0].created;
  const feb = (await db.query(
    "select public.generate_school_monthly_charges($1,'2027-02-01') as created",
    [school],
  )).rows[0].created;
  const mar = (await db.query(
    "select public.generate_school_monthly_charges($1,'2027-03-01') as created",
    [school],
  )).rows[0].created;
  assert.deepEqual([dec,jan,feb,mar],[1,1,1,1]);

  const charges = (await db.query(
    `select competence,description,gross_amount,discount_amount,due_on
     from public.receivable_charges
     where school_id=$1 and billing_plan_id=$2 and competence<'2027-04-01'
     order by competence`,
    [school,plan],
  )).rows;
  assert.deepEqual(charges.map((row)=>[
    row.competence.toISOString().slice(0,10),row.description,Number(row.gross_amount),Number(row.discount_amount),row.due_on.toISOString().slice(0,10),
  ]),[
    ["2026-12-01","Mensalidade base",500,0,"2026-12-10"],
    ["2027-01-01","Mensalidade reajustada 2027",550,50,"2027-01-15"],
    ["2027-02-01","Mensalidade reajustada 2027",550,50,"2027-02-15"],
    ["2027-03-01","Mensalidade com bolsa ampliada",600,100,"2027-03-20"],
  ]);
  console.log("PASS monthly generation applies the complete terms version for each competence and preserves prior charges");

  await actor(finance);
  const overview = (await db.query(
    "select public.get_school_finance_overview($1) as result",
    [school],
  )).rows[0].result;
  const planInOverview = overview.billingPlans.find((row)=>row.id===plan);
  assert.equal(planInOverview.description,"Mensalidade base");
  assert.equal(planInOverview.monthlyAmount,500);
  assert.equal(planInOverview.discountAmount,0);
  assert.equal(planInOverview.dueDay,10);
  assert.equal(overview.billingPlanTermVersions.length,2);
  assert.equal(overview.billingPlanTermVersions[0].effectiveOn,"2027-03-01");
  assert.equal(overview.billingPlanTermVersions[1].effectiveOn,"2027-01-01");
  console.log("PASS Finance overview returns the current effective terms plus upcoming scheduled versions");

  await db.exec("reset role");
  await assert.rejects(
    db.query(
      "update public.billing_plan_term_versions set monthly_amount=999 where school_id=$1 and id=$2",
      [school,januaryVersion],
    ),
    /append-only/i,
  );
  await assert.rejects(
    db.query(
      "delete from public.billing_plan_term_versions where school_id=$1 and id=$2",
      [school,marchVersion],
    ),
    /append-only/i,
  );
  console.log("PASS term version history cannot be updated or deleted");

  console.log(JSON.stringify({
    migration:"20261203040000_school_finance_contract_term_versions.sql",
    scenarios:11,
    assertions:32,
    versions:versions.rows.length,
    competenceCharges:charges.length,
    readModelVersions:overview.billingPlanTermVersions.length,
  },null,2));
} finally {
  await db.close();
}
