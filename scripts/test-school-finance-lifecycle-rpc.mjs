import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const db = new PGlite();
const director = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const director2 = "11111111-aaaa-4aaa-8aaa-111111111111";
const finance = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const secretary = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const student = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const student2 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const plan = "22222222-3333-4333-8333-222222222221";
const unpaidCharge = "33333333-4444-4444-8444-333333333331";
const paidCharge = "33333333-4444-4444-8444-333333333332";
const payment = "44444444-5555-4555-8555-444444444441";
const allocation = "55555555-6666-4666-8666-555555555551";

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
    "insert into auth.users(id) values ($1),($2),($3),($4)",
    [director,director2,finance,secretary],
  );
  await db.query(
    "insert into public.school_memberships(id,school_id,user_id,role,status,activated_at) values " +
    "('99999999-aaaa-4aaa-8aaa-999999999991',$1,$2,'school_admin','active',now())," +
    "('99999999-aaaa-4aaa-8aaa-999999999992',$1,$3,'school_admin','active',now())," +
    "('99999999-aaaa-4aaa-8aaa-999999999993',$1,$4,'finance','active',now())," +
    "('99999999-aaaa-4aaa-8aaa-999999999994',$1,$5,'secretary','active',now())",
    [school,director,director2,finance,secretary],
  );

  const stage = (await db.query(
    "select id from public.education_stages where school_id=$1 and code='ef_1'",
    [school],
  )).rows[0].id;
  await db.query(
    "insert into public.students(id,school_id,full_name,education_stage_id,record_status) values " +
    "($1,$3,'Estudante de contrato',$4,'active'),($2,$3,'Estudante de cobrança',$4,'active')",
    [student,student2,school,stage],
  );

  await db.query(
    `insert into public.billing_plans(
      id,school_id,student_id,contract_number,description,monthly_amount,discount_amount,
      due_day,starts_on,billing_frequency,status,approved_by,approved_at
    ) values ($1,$2,$3,'LIFE-001','Contrato mensal de teste',500,0,10,'2026-01-01',
      'monthly','active',$4,now())`,
    [plan,school,student,director],
  );

  await db.query(
    `insert into public.receivable_charges(
      id,school_id,student_id,reference_code,competence,description,charge_type,
      gross_amount,due_on,status,issued_at,created_by
    ) values
      ($1,$3,$4,'LIFE-UNPAID','2026-12-01','Cobrança sem pagamento','tuition',300,
        '2026-12-10','issued',now(),$5),
      ($2,$3,$6,'LIFE-PAID','2026-12-01','Cobrança com pagamento','tuition',200,
        '2026-12-10','issued',now(),$5)`,
    [unpaidCharge,paidCharge,school,student2,director,student],
  );
  await db.query(
    `insert into public.payments(
      id,school_id,receipt_number,student_id,amount,payment_method,status,
      paid_at,confirmed_at,confirmed_by,created_by
    ) values ($1,$2,'REC-LIFE-001',$3,100,'pix','confirmed',now(),now(),$4,$4)`,
    [payment,school,student2,director],
  );
  await db.query(
    `insert into public.payment_allocations(
      id,school_id,payment_id,receivable_charge_id,amount,allocated_by
    ) values ($1,$2,$3,$4,100,$5)`,
    [allocation,school,payment,paidCharge,director],
  );

  await actor(finance);
  const voided = (await db.query(
    "select public.void_school_receivable_charge($1,$2,'Cobrança lançada em duplicidade') as id",
    [school,unpaidCharge],
  )).rows[0].id;
  assert.equal(voided,unpaidCharge);
  const voidedRow = (await db.query(
    "select status,voided_at,void_reason from public.receivable_charges where school_id=$1 and id=$2",
    [school,unpaidCharge],
  )).rows[0];
  assert.equal(voidedRow.status,"void");
  assert.ok(voidedRow.voided_at);
  assert.equal(voidedRow.void_reason,"Cobrança lançada em duplicidade");
  const event = (await db.query(
    "select event_type,previous_status,new_status,reason from public.receivable_charge_events where school_id=$1 and receivable_charge_id=$2",
    [school,unpaidCharge],
  )).rows[0];
  assert.deepEqual(event,{
    event_type:"voided",
    previous_status:"issued",
    new_status:"void",
    reason:"Cobrança lançada em duplicidade",
  });
  console.log("PASS Finance can void an unpaid charge with a reason and append-only event");

  await assert.rejects(
    db.query(
      "select public.void_school_receivable_charge($1,$2,'Cobrança recebida indevidamente')",
      [school,paidCharge],
    ),
    /receipt allocation cannot be voided|receipt allocation/i,
  );
  console.log("PASS a charge with any receipt allocation cannot be voided");

  await assert.rejects(
    db.query(
      "select public.void_school_receivable_charge($1,$2,'curto')",
      [school,paidCharge],
    ),
    /reason between 10 and 500/i,
  );
  console.log("PASS void reason is mandatory and bounded");

  await actor(secretary);
  const hiddenEvents = await db.query(
    "select id from public.receivable_charge_events where school_id=$1",
    [school],
  );
  assert.equal(hiddenEvents.rows.length,0);
  await assert.rejects(
    db.query(
      "select public.void_school_receivable_charge($1,$2,'Tentativa sem permissão')",
      [school,paidCharge],
    ),
    /Only Finance or school management/i,
  );
  console.log("PASS non-finance roles cannot read or void finance charge events");

  await actor(finance);
  await assert.rejects(
    db.query(
      "select public.change_school_billing_plan_status($1,$2,'suspend',null,'Suspensão por solicitação')",
      [school,plan],
    ),
    /Only school management/i,
  );
  console.log("PASS Finance cannot change contractual status");

  await actor(director);
  await db.query(
    "select public.change_school_billing_plan_status($1,$2,'suspend',null,'Suspensão solicitada pela família')",
    [school,plan],
  );
  let planRow = (await db.query(
    "select status,ends_on from public.billing_plans where school_id=$1 and id=$2",
    [school,plan],
  )).rows[0];
  assert.equal(planRow.status,"suspended");
  assert.equal(planRow.ends_on,null);
  await assert.rejects(
    db.query(
      "select public.change_school_billing_plan_status($1,$2,'suspend',null,'Repetir suspensão contratual')",
      [school,plan],
    ),
    /Only an active contract/i,
  );
  await db.query(
    "select public.change_school_billing_plan_status($1,$2,'resume',null,'Retomada autorizada pela Direção')",
    [school,plan],
  );
  planRow = (await db.query(
    "select status from public.billing_plans where school_id=$1 and id=$2",
    [school,plan],
  )).rows[0];
  assert.equal(planRow.status,"active");
  console.log("PASS Direction can suspend and resume a contract with history");

  const nextMonth = (await db.query(
    "select (date_trunc('month',current_date)+interval '1 month')::date as value",
  )).rows[0].value;
  const currentMonth = (await db.query(
    "select date_trunc('month',current_date)::date as value",
  )).rows[0].value;
  const currentCompetenceCharges = (await db.query(
    "select public.generate_school_monthly_charges($1,$2) as created",
    [school,currentMonth],
  )).rows[0].created;
  assert.equal(currentCompetenceCharges,0);
  const resumedCompetenceCharges = (await db.query(
    "select public.generate_school_monthly_charges($1,$2) as created",
    [school,nextMonth],
  )).rows[0].created;
  assert.equal(resumedCompetenceCharges,1);
  console.log("PASS resumed billing starts at the next full competence without retroactive monthly charges");

  const endMonth = (await db.query(
    "select ($1::date+interval '1 month')::date as value",
    [nextMonth],
  )).rows[0].value;
  const midMonth = (await db.query(
    "select ($1::date + interval '5 days')::date as value",
    [endMonth],
  )).rows[0].value;
  await assert.rejects(
    db.query(
      "select public.change_school_billing_plan_status($1,$2,'end',$3,'Encerramento fora da competência')",
      [school,plan,midMonth],
    ),
    /first day of a future billing month/i,
  );
  await db.query(
    "select public.change_school_billing_plan_status($1,$2,'end',$3,'Encerramento contratual autorizado')",
    [school,plan,endMonth],
  );
  planRow = (await db.query(
    "select status,ends_on from public.billing_plans where school_id=$1 and id=$2",
    [school,plan],
  )).rows[0];
  assert.equal(planRow.status,"ended");
  const expectedEnd = (await db.query(
    "select ($1::date - interval '1 day')::date as value",
    [endMonth],
  )).rows[0].value;
  assert.equal(String(planRow.ends_on).slice(0,10),String(expectedEnd).slice(0,10));
  const history = await db.query(
    "select change_reason,previous_values->>'status' as previous_status,new_values->>'status' as new_status,new_values->>'effective_on' as effective_on from public.billing_plan_changes where school_id=$1 and billing_plan_id=$2 order by changed_at",
    [school,plan],
  );
  assert.deepEqual(
    history.rows.map((row)=>[row.change_reason,row.previous_status,row.new_status]),
    [
      ["lifecycle:suspend","active","suspended"],
      ["lifecycle:resume","suspended","active"],
      ["lifecycle:end","active","ended"],
    ],
  );
  assert.equal(history.rows[1].effective_on,nextMonth.toISOString().slice(0,10));
  assert.equal(history.rows[2].effective_on,endMonth.toISOString().slice(0,10));
  console.log("PASS contract end takes effect at a future competence and preserves a full history");

  await db.exec("reset role");

  await assert.rejects(
    db.query(
      "update public.billing_plan_changes set change_reason='edited' where school_id=$1 and billing_plan_id=$2",
      [school,plan],
    ),
    /append-only/i,
  );
  await assert.rejects(
    db.query(
      "update public.receivable_charge_events set reason='edited' where school_id=$1 and receivable_charge_id=$2",
      [school,unpaidCharge],
    ),
    /append-only/i,
  );
  console.log("PASS contract and charge event histories are append-only");

  await actor(director2);
  await assert.rejects(
    db.query(
      "select public.change_school_billing_plan_status($1,$2,'resume',null,'Retomada de contrato encerrado')",
      [school,plan],
    ),
    /Only a suspended contract/i,
  );
  console.log("PASS an ended contract cannot be resumed");

  await actor(finance);
  const overview = (await db.query(
    "select public.get_school_finance_overview($1) as result",
    [school],
  )).rows[0].result;
  const paidChargeInOverview = overview.receivableCharges.find((row) => row.id === paidCharge);
  const unpaidChargeInOverview = overview.receivableCharges.find((row) => row.id === unpaidCharge);
  assert.equal(paidChargeInOverview.hasPaymentHistory,true);
  assert.equal(unpaidChargeInOverview.hasPaymentHistory,false);
  console.log("PASS Finance read model exposes immutable allocation history separately from net amount paid");

  console.log(JSON.stringify({
    migration:"20261203033000_school_finance_charge_and_contract_lifecycle.sql",
    scenarios:11,
    assertions:27,
    publicChargeEventsRls:(await db.query(
      "select rowsecurity from pg_tables where schemaname='public' and tablename='receivable_charge_events'",
    )).rows[0].rowsecurity,
  },null,2));
} finally {
  await db.close();
}
