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
const secondStudent = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const cash = "11111111-2222-4222-8222-111111111111";
const planRequest = [
  school, student, "Mensalidade escolar", 480, 40, 31,
  "2026-12-01", null, "CONTRATO-2026-001", "monthly",
];

async function actor(userId) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
  await db.exec("set role authenticated");
}

async function migrationSetup() {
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
}

try {
  await migrationSetup();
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
  await db.query(
    "insert into public.students(id,school_id,full_name,education_stage_id,record_status) values " +
    "($1,$2,'Ana Estudante',$3,'active'),($4,$2,'Bia Estudante',$3,'active')",
    [student, school, stage.rows[0].id, secondStudent],
  );
  const revenueCategory = "22222222-3333-4333-8333-222222222222";
  const expenseCategory = "22222222-3333-4333-8333-222222222223";
  await db.query(
    "insert into public.finance_categories(id,school_id,code,name,category_type) values " +
    "($1,$2,'tuition','Mensalidades','revenue'),($3,$2,'services','Serviços escolares','expense')",
    [revenueCategory, school, expenseCategory],
  );
  await db.query(
    "insert into public.cash_accounts(id,school_id,code,name,account_type,opening_balance,opening_balance_date,is_active) " +
    "values ($1,$2,'principal','Conta principal','bank',1000,'2026-01-01',true)",
    [cash, school],
  );

  await actor(finance);
  const planIdResult = await db.query(
    "select public.create_school_billing_plan($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as id",
    planRequest,
  );
  const planId = planIdResult.rows[0].id;
  const plan = await db.query(
    "select status,monthly_amount::text as monthly_amount,discount_amount::text as discount_amount,due_day,approved_by " +
    "from public.billing_plans where school_id=$1 and id=$2",
    [school, planId],
  );
  assert.deepEqual(plan.rows[0], {
    status: "draft", monthly_amount: "480.00", discount_amount: "40.00",
    due_day: 31, approved_by: null,
  });
  const createAudit = await db.query(
    "select change_reason,changed_by from public.billing_plan_changes where school_id=$1 and billing_plan_id=$2",
    [school, planId],
  );
  assert.equal(createAudit.rows[0].change_reason, "created");
  assert.equal(createAudit.rows[0].changed_by, finance);
  console.log("PASS Finance creates a draft monthly contract and records its author");

  await assert.rejects(
    db.query("select public.create_school_billing_plan($1,$2,'Duplicate',300,0,10,'2026-12-01',null,null,'monthly')", [school, student]),
    /already has a monthly billing plan/i,
  );
  console.log("PASS duplicate monthly contract creation is rejected");

  await assert.rejects(
    db.query("select public.approve_school_billing_plan($1,$2)", [school, planId]),
    /Only school management may approve/i,
  );
  await actor(admin);
  await db.query("select public.approve_school_billing_plan($1,$2)", [school, planId]);
  const approved = await db.query(
    "select status,approved_by,approved_at is not null as approved from public.billing_plans where school_id=$1 and id=$2",
    [school, planId],
  );
  assert.deepEqual(approved.rows[0], { status: "active", approved_by: admin, approved: true });
  console.log("PASS only Direction approves recurring contracts");

  await actor(finance);
  const secondPlanId = (await db.query(
    "select public.create_school_billing_plan($1,$2,'Mensalidade nova',350,0,5,'2027-01-01',null,'CONTRATO-2027-002','monthly') as id",
    [school, secondStudent],
  )).rows[0].id;
  await actor(admin);
  await db.query("select public.approve_school_billing_plan($1,$2)", [school, secondPlanId]);

  await actor(finance);
  const createdDecember = await db.query(
    "select public.generate_school_monthly_charges($1,'2026-12-01'::date) as created",
    [school],
  );
  assert.equal(createdDecember.rows[0].created, 1);
  const decemberCharge = await db.query(
    "select id,student_id,reference_code,charge_type,gross_amount::text as gross_amount,discount_amount::text as discount_amount,to_char(due_on,'YYYY-MM-DD') as due_on,status " +
    "from public.receivable_charges where school_id=$1 and billing_plan_id=$2",
    [school, planId],
  );
  assert.equal(decemberCharge.rows[0].student_id, student);
  assert.equal(decemberCharge.rows[0].charge_type, "tuition");
  assert.equal(decemberCharge.rows[0].gross_amount, "480.00");
  assert.equal(decemberCharge.rows[0].discount_amount, "40.00");
  assert.equal(decemberCharge.rows[0].due_on, "2026-12-31");
  assert.equal(decemberCharge.rows[0].status, "issued");
  const repeatedDecember = await db.query(
    "select public.generate_school_monthly_charges($1,'2026-12-01'::date) as created",
    [school],
  );
  assert.equal(repeatedDecember.rows[0].created, 0);
  const invalidCompetence = db.query(
    "select public.generate_school_monthly_charges($1,'2026-12-15'::date)",
    [school],
  );
  await assert.rejects(invalidCompetence, /first day of a month/i);
  const january = await db.query(
    "select public.generate_school_monthly_charges($1,'2027-01-01'::date) as created",
    [school],
  );
  assert.equal(january.rows[0].created, 2);
  console.log("PASS monthly charges are issued once per competence, clamp due dates and include eligible plans only");

  const chargeId = decemberCharge.rows[0].id;
  const requestId = "99999999-1111-4111-8111-999999999991";
  const paymentId = (await db.query(
    "select public.record_school_payment($1,$2,200,'2026-12-02T12:00:00Z','pix',$3,$4,'Parcela recebida') as id",
    [school, chargeId, cash, requestId],
  )).rows[0].id;
  const receipt = await db.query(
    "select status,amount::text as amount,provider,provider_reference,receipt_number from public.payments where school_id=$1 and id=$2",
    [school, paymentId],
  );
  assert.deepEqual(receipt.rows[0], {
    status: "confirmed", amount: "200.00",
    provider: "school_portal_manual", provider_reference: requestId,
    receipt_number: receipt.rows[0].receipt_number,
  });
  const allocation = await db.query(
    "select amount::text as amount from public.payment_allocations where school_id=$1 and payment_id=$2",
    [school, paymentId],
  );
  assert.deepEqual(allocation.rows, [{ amount: "200.00" }]);
  const ledgerEntry = await db.query(
    "select direction,amount::text as amount,cash_account_id from public.cash_transactions where school_id=$1 and source_type='payment' and source_id=$2",
    [school, paymentId],
  );
  assert.deepEqual(ledgerEntry.rows[0], { direction: "inflow", amount: "200.00", cash_account_id: cash });
  const retry = await db.query(
    "select public.record_school_payment($1,$2,200,'2026-12-02T12:00:00Z','pix',$3,$4,'Parcela recebida') as id",
    [school, chargeId, cash, requestId],
  );
  assert.equal(retry.rows[0].id, paymentId);
  const paymentCount = await db.query(
    "select count(*)::int as n from public.payments where school_id=$1 and provider_reference=$2",
    [school, requestId],
  );
  assert.equal(paymentCount.rows[0].n, 1);
  const cashCount = await db.query(
    "select count(*)::int as n from public.cash_transactions where school_id=$1 and source_type='payment' and source_id=$2",
    [school, paymentId],
  );
  assert.equal(cashCount.rows[0].n, 1);
  await assert.rejects(
    db.query(
      "select public.record_school_payment($1,$2,250,'2026-12-02T12:00:00Z','pix',$3,$4,null)",
      [school, chargeId, cash, requestId],
    ),
    /already used with different details/i,
  );
  await assert.rejects(
    db.query(
      "select public.record_school_payment($1,$2,300,'2026-12-02T12:00:00Z','pix',$3,$4,null)",
      [school, chargeId, cash, "99999999-1111-4111-8111-999999999992"],
    ),
    /approved|exceeds|balance/i,
  );
  const chargeBalance = await db.query(
    "select balance from public.receivable_balances where school_id=$1 and charge_id=$2",
    [school, chargeId],
  );
  assert.equal(Number(chargeBalance.rows[0].balance), 240);
  console.log("PASS payment is atomic, allocated, confirmed, idempotent and rejects overpayment");

  const vendorId = (await db.query(
    "select public.create_school_vendor($1,'Fornecedor Legal','Fornecedor Teste','12345678000190','contato@example.test','71999990000') as id",
    [school],
  )).rows[0].id;
  const payableId = (await db.query(
    "select public.create_school_payable($1,$2,$3,'NF-2026-01','Serviço de manutenção','2026-12-01',1200,'2026-12-20') as id",
    [school, vendorId, expenseCategory],
  )).rows[0].id;
  const payableDraft = await db.query(
    "select status,approved_by,approved_at from public.payables where school_id=$1 and id=$2",
    [school, payableId],
  );
  assert.deepEqual(payableDraft.rows[0], { status: "draft", approved_by: null, approved_at: null });
  await assert.rejects(
    db.query("select public.approve_school_payable($1,$2)", [school, payableId]),
    /Only school management may approve/i,
  );
  await actor(admin);
  await db.query("select public.approve_school_payable($1,$2)", [school, payableId]);
  await actor(finance);
  const firstSettlement = (await db.query(
    "select public.settle_school_payable($1,$2,300,'2026-12-03T12:00:00Z','bank_transfer',$3) as id",
    [school, payableId, cash],
  )).rows[0].id;
  const secondSettlement = (await db.query(
    "select public.settle_school_payable($1,$2,900,'2026-12-04T12:00:00Z','pix',$3) as id",
    [school, payableId, cash],
  )).rows[0].id;
  assert.ok(firstSettlement);
  assert.ok(secondSettlement);
  await assert.rejects(
    db.query("select public.settle_school_payable($1,$2,0.01,now(),'pix',$3)", [school, payableId, cash]),
    /approved|exceeds|balance/i,
  );
  const payableFinal = await db.query(
    "select status,balance from public.payable_balances where school_id=$1 and payable_id=$2",
    [school, payableId],
  );
  assert.deepEqual(payableFinal.rows[0], { status: "paid", balance: "0.00" });
  console.log("PASS vendor, payable draft, Direction approval and partial/final settlements use the cash ledger");

  const formOptions = await db.query(
    "select public.get_school_finance_form_options($1) as options",
    [school],
  );
  assert.equal(formOptions.rows[0].options.students.length, 2);
  assert.equal(formOptions.rows[0].options.vendors[0].name, "Fornecedor Teste");
  assert.equal(formOptions.rows[0].options.expenseCategories.length, 1);
  console.log("PASS form options disclose only active student names, vendors and expense categories");

  await assert.rejects(
    db.query(
      "insert into public.billing_plans(school_id,student_id,description,monthly_amount,due_day,starts_on,billing_frequency,status,approved_by,approved_at) values ($1,$2,'Direct',200,10,'2026-12-01','monthly','active',$3,now())",
      [school, student, admin],
    ),
  );
  await assert.rejects(
    db.query(
      "insert into public.payments(school_id,receipt_number,student_id,amount,payment_method,status,created_by) values ($1,'DIRECT-001',$2,10,'pix','pending',$3)",
      [school, student, finance],
    ),
  );
  await assert.rejects(
    db.query(
      "insert into public.cash_transactions(school_id,cash_account_id,direction,amount,occurred_at,description,source_type,source_id,created_by) values ($1,$2,'inflow',1,now(),'Direct','adjustment',gen_random_uuid(),$3)",
      [school, cash, finance],
    ),
  );
  console.log("PASS direct billing, payment and cash-ledger writes are blocked by RLS");

  await assert.rejects(
    db.query("select public.create_school_cash_account($1,'other','Other','cash',0,'2026-01-01',null,null)", [school]),
    /Only school management may configure cash accounts/i,
  );
  await actor(admin);
  const secondCashId = (await db.query(
    "select public.create_school_cash_account($1,'petty','Fundo pequeno','cash',100,'2026-12-01',null,null) as id",
    [school],
  )).rows[0].id;
  assert.ok(secondCashId);
  console.log("PASS only Direction can configure cash accounts");

  await actor(secretary);
  await assert.rejects(
    db.query("select public.get_school_finance_form_options($1)", [school]),
    /Only active Finance or school management/i,
  );
  await assert.rejects(
    db.query("select public.create_school_vendor($1,'Forbidden',null,null,null,null)", [school]),
    /Only Finance or school management/i,
  );
  await actor(finance);
  await assert.rejects(
    db.query("select public.generate_school_monthly_charges($1,'2026-12-01'::date)", ["eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"]),
    /Only Finance or school management/i,
  );
  console.log("PASS finance write workflows deny Secretariat and cross-tenant access");

  console.log(JSON.stringify({
    result: "PASS",
    scenarios: 10,
    assertions: 40,
    receiptIdempotency: true,
    directWritesBlocked: true,
    leastPrivilege: true,
  }, null, 2));
} finally {
  await db.close();
}
