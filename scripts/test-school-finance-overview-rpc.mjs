import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const db = new PGlite();
const school = "f43ad7c9-6e5e-4d0a-a103-12d646beb6f0";
const admin = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const finance = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const secretary = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const student = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const plan = "11111111-aaaa-4aaa-8aaa-111111111111";
const category = "22222222-aaaa-4aaa-8aaa-222222222222";
const cash = "33333333-aaaa-4aaa-8aaa-333333333333";
const charge = "44444444-aaaa-4aaa-8aaa-444444444444";
const paymentRequest = "55555555-aaaa-4aaa-8aaa-555555555555";
let vendor;
let payable;


async function actor(userId) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
  await db.exec("set role authenticated");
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
      bucket_id text references storage.buckets(id),name text,
      unique(bucket_id,name)
    );
  `);

  const migrationDir = path.join(root, "supabase", "migrations");
  const migrations = (await readdir(migrationDir))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  for (const name of migrations) {
    await db.exec(await readFile(path.join(migrationDir, name), "utf8"));
  }

  await db.query(
    "insert into auth.users(id) values ($1),($2),($3)",
    [admin, finance, secretary],
  );
  await db.query(
    "insert into public.school_memberships(id,school_id,user_id,role,status,activated_at) values " +
    "('99999999-aaaa-4aaa-8aaa-999999999991',$1,$2,'school_admin','active',now())," +
    "('99999999-aaaa-4aaa-8aaa-999999999992',$1,$3,'finance','active',now())," +
    "('99999999-aaaa-4aaa-8aaa-999999999993',$1,$4,'secretary','active',now())",
    [school, admin, finance, secretary],
  );

  const stage = await db.query(
    "select id from public.education_stages where school_id=$1 and code='ef_1'",
    [school],
  );
  assert.equal(stage.rows.length, 1);
  await db.query(
    "insert into public.students(id,school_id,full_name,education_stage_id,record_status) values ($1,$2,'Estudante Financeiro',$3,'active')",
    [student, school, stage.rows[0].id],
  );
  await db.query(
    "insert into public.billing_plans(id,school_id,student_id,contract_number,description,monthly_amount,discount_amount,due_day,starts_on,billing_frequency,status,approved_by,approved_at) values ($1,$2,$3,'CONTRATO-001','Mensalidade',480,40,10,'2026-12-01','monthly','active',$4,now())",
    [plan, school, student, admin],
  );
  await db.query(
    "insert into public.finance_categories(id,school_id,code,name,category_type) values ($1,$2,'tuition','Mensalidade','revenue'),('22222222-aaaa-4aaa-8aaa-222222222223',$2,'services','Serviços','expense')",
    [category, school],
  );
  await db.query(
    "insert into public.cash_accounts(id,school_id,code,name,account_type,opening_balance,opening_balance_date,is_active) values ($1,$2,'main','Conta Principal','bank',1000,'2026-01-01',true)",
    [cash, school],
  );
  await db.query(
    "insert into public.receivable_charges(id,school_id,student_id,billing_plan_id,category_id,reference_code,competence,description,charge_type,gross_amount,due_on,status,issued_at,created_by) values ($1,$2,$3,$4,$5,'REC-OVERVIEW-001','2026-12-01','Mensalidade dezembro','tuition',480,'2026-12-10','partially_paid',now(),$6)",
    [charge, school, student, plan, category, admin],
  );
  // Use the canonical transactional payment RPC; direct payment inserts are
  // intentionally disabled by the final finance-write migration.
  await actor(finance);
  await db.query(
    "select public.record_school_payment($1,$2,100,now(),'pix',$3,$4,'Finance overview fixture')",
    [school, charge, cash, paymentRequest],
  );

  // Exercise vendor, payable approval and settlement through their canonical RPCs.
  const vendorResult = await db.query(
    "select public.create_school_vendor($1,'Fornecedor Legal','Fornecedor Demo',null,null,null) as id",
    [school],
  );
  vendor = vendorResult.rows[0].id;
  const payableResult = await db.query(
    "select public.create_school_payable($1,$2,'22222222-aaaa-4aaa-8aaa-222222222223','DOC-OVERVIEW-001','Serviço escolar','2026-12-01',120,'2026-12-15') as id",
    [school, vendor],
  );
  payable = payableResult.rows[0].id;
  await actor(admin);
  await db.query("select public.approve_school_payable($1,$2)", [school, payable]);
  await actor(finance);
  await db.query(
    "select public.settle_school_payable($1,$2,50,now(),'pix',$3)",
    [school, payable, cash],
  );
  await actor(finance);
  const result = await db.query(
    "select public.get_school_finance_overview($1) as overview",
    [school],
  );
  const overview = result.rows[0].overview;
  assert.equal(overview.metrics.activeMonthlyPlanCount, 1);
  assert.equal(Number(overview.metrics.monthlyContractValue), 440);
  assert.equal(Number(overview.metrics.openReceivableBalance), 380);
  assert.equal(Number(overview.metrics.overdueReceivableBalance), 0);
  assert.equal(Number(overview.metrics.receiptsThisMonth), 100);
  assert.equal(Number(overview.metrics.openPayablesBalance), 70);
  assert.equal(Number(overview.metrics.cashPosition), 1050);

  assert.equal(overview.billingPlans.length, 1);
  assert.equal(overview.billingPlans[0].studentName, "Estudante Financeiro");
  assert.equal(overview.receivableCharges.length, 1);
  assert.equal(overview.receivableCharges[0].status, "partially_paid");
  assert.equal(Number(overview.receivableCharges[0].balance), 380);
  assert.equal(overview.payments[0].studentName, "Estudante Financeiro");
  assert.equal(overview.payables[0].vendorName, "Fornecedor Demo");
  assert.equal(Number(overview.payables[0].balance), 70);
  assert.equal(Number(overview.cashAccounts[0].currentBalance), 1050);
  assert.equal(overview.cashTransactions.length, 2);
  console.log("PASS Finance overview derives contracts, receivables, payments, payables and cash position from canonical tables");

  await actor(secretary);
  await assert.rejects(
    db.query("select public.get_school_finance_overview($1)", [school]),
    /Only active Finance or school management membership may read financial records/i,
  );
  await actor(finance);
  await assert.rejects(
    db.query("select public.get_school_finance_overview($1)", ["eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"]),
    /Only active Finance or school management membership may read financial records/i,
  );
  console.log("PASS finance overview denies Secretariat and cross-tenant reads");

  await actor(admin);
  const adminOverview = await db.query(
    "select public.get_school_finance_overview($1) as overview",
    [school],
  );
  assert.equal(adminOverview.rows[0].overview.billingPlans.length, 1);
  console.log("PASS school management can read its own finance overview");

  console.log(JSON.stringify({
    result: "PASS",
    checks: 3,
    assertions: 17,
    tenantScoped: true,
    leastPrivilege: true,
  }, null, 2));
} finally {
  await db.close();
}
