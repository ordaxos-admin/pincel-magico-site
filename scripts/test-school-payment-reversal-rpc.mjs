import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const db = new PGlite();
const school = "f43ad7c9-6e5e-4d0a-a103-12d646beb6f0";
const otherSchool = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const director = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const director2 = "11111111-aaaa-4aaa-8aaa-111111111111";
const finance = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const secretary = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const student = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const cash = "22222222-3333-4333-8333-222222222222";
const charge = "33333333-4444-4444-8444-333333333333";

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
  for (const name of (await readdir(dir)).filter((x)=>x.endsWith(".sql")).sort()) {
    await db.exec(await readFile(path.join(dir,name),"utf8"));
  }
}

try {
  await setup();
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
  const stage = await db.query(
    "select id from public.education_stages where school_id=$1 and code='ef_1'",
    [school],
  );
  await db.query(
    "insert into public.students(id,school_id,full_name,education_stage_id,record_status) values ($1,$2,'Estudante Estorno',$3,'active')",
    [student,school,stage.rows[0].id],
  );
  const category = "44444444-5555-4555-8555-444444444444";
  await db.query(
    "insert into public.finance_categories(id,school_id,code,name,category_type) values ($1,$2,'tuition','Mensalidades','revenue')",
    [category,school],
  );
  await db.query(
    "insert into public.cash_accounts(id,school_id,code,name,account_type,opening_balance,opening_balance_date,is_active) values ($1,$2,'bank','Banco principal','bank',1000,'2026-01-01',true)",
    [cash,school],
  );
  await db.query(
    "insert into public.receivable_charges(id,school_id,student_id,category_id,reference_code,competence,description,charge_type,gross_amount,due_on,status,issued_at,created_by) values ($1,$2,$3,$4,'CHARGE-REVERSAL-001','2026-12-01','Mensalidade de dezembro','tuition',250,'2026-12-10','issued',now(),$5)",
    [charge,school,student,category,director],
  );

  await actor(finance);
  const paymentId = (await db.query(
    "select public.record_school_payment($1,$2,200,'2026-12-03T12:00:00Z','pix',$3,$4,'Recebimento original') as id",
    [school,charge,cash,"55555555-6666-4666-8666-555555555551"],
  )).rows[0].id;
  const allocation = await db.query(
    "select id,amount from public.payment_allocations where school_id=$1 and payment_id=$2",
    [school,paymentId],
  );
  const allocationId = allocation.rows[0].id;
  assert.equal(Number(allocation.rows[0].amount),200);

  const requestId = (await db.query(
    "select public.request_school_payment_reversal($1,$2,80,'Pagamento duplicado pela família') as id",
    [school,allocationId],
  )).rows[0].id;
  await assert.rejects(
    db.query("select public.request_school_payment_reversal($1,$2,121,'Outra solicitação inválida')",[school,allocationId]),
    /exceeds|available/i,
  );
  const beforeDecision = await db.query(
    "select count(*)::int as n from public.payment_reversal_decisions where school_id=$1",
    [school],
  );
  assert.equal(beforeDecision.rows[0].n,0);
  console.log("PASS Finance can request a partial reversal and the request reserves its allocation amount");

  await assert.rejects(
    db.query("select public.decide_school_payment_reversal($1,$2,'approved','Aprovado',$3)",[school,requestId,cash]),
    /Only school management/i,
  );
  await actor(director);
  const selfRequest=(await db.query("select public.request_school_payment_reversal($1,$2,10,'Pedido do proprio diretor') as id",[school,allocationId])).rows[0].id;
  await assert.rejects(
    db.query("select public.decide_school_payment_reversal($1,$2,'approved','Aprovado',$3)",[school,selfRequest,cash]),
    /different Direction operator/i,
  );
  await actor(director2);
  await db.query("select public.decide_school_payment_reversal($1,$2,'rejected','Pedido rejeitado por independencia')",[school,selfRequest]);
  await actor(director);
  console.log("PASS only a different Direction operator can decide a reversal request");

  console.log("PASS only a different Direction operator can decide a reversal request");

  const decisionId = (await db.query(
    "select public.decide_school_payment_reversal($1,$2,'approved','Estorno autorizado após conferência',$3) as id",
    [school,requestId,cash],
  )).rows[0].id;
  const repeatDecision = await db.query(
    "select public.decide_school_payment_reversal($1,$2,'approved','Retry approval',$3) as id",
    [school,requestId,cash],
  );
  assert.equal(repeatDecision.rows[0].id,decisionId);
  const decisions = await db.query(
    "select decision,confirmed_reversal_id,cash_account_id,decided_by from public.payment_reversal_decisions where school_id=$1 and id=$2",
    [school,decisionId],
  );
  assert.deepEqual(decisions.rows[0], {
    decision:"approved",
    confirmed_reversal_id:decisions.rows[0].confirmed_reversal_id,
    cash_account_id:cash,
    decided_by:director,
  });
  const confirmedReversalId = decisions.rows[0].confirmed_reversal_id;
  const refund = await db.query(
    "select direction,amount::text as amount,source_type,source_id,cash_account_id from public.cash_transactions where school_id=$1 and source_type='refund' and source_id=$2",
    [school,confirmedReversalId],
  );
  assert.deepEqual(refund.rows[0],{
    direction:"outflow",amount:"80.00",source_type:"refund",
    source_id:confirmedReversalId,cash_account_id:cash,
  });
  const oneRefund = await db.query(
    "select count(*)::int as n from public.cash_transactions where school_id=$1 and source_type='refund' and source_id=$2",
    [school,confirmedReversalId],
  );
  assert.equal(oneRefund.rows[0].n,1);
  console.log("PASS approved reversal creates one immutable confirmed reversal and one refund cash outflow; retry is idempotent");

  const chargeAfterFirstRefund = await db.query(
    "select total_amount,amount_paid,balance from public.receivable_balances where school_id=$1 and charge_id=$2",
    [school,charge],
  );
  assert.equal(Number(chargeAfterFirstRefund.rows[0].amount_paid),120);
  assert.equal(Number(chargeAfterFirstRefund.rows[0].balance),130);
  assert.equal(Number(chargeAfterFirstRefund.rows[0].total_amount),250);
  console.log("PASS charge balance is recalculated from original payment less confirmed refund without deleting receipt");

  await actor(finance);
  const secondRequest = (await db.query(
    "select public.request_school_payment_reversal($1,$2,120,'Devolução total do saldo restante') as id",
    [school,allocationId],
  )).rows[0].id;
  await assert.rejects(
    db.query("select public.request_school_payment_reversal($1,$2,0.01,'Valor acima do saldo')",[school,allocationId]),
    /exceeds|available/i,
  );
  await actor(director);
  const rejectionId = (await db.query(
    "select public.decide_school_payment_reversal($1,$2,'rejected','Solicitação não aprovada pela documentação',$3) as id",
    [school,secondRequest,null],
  )).rows[0].id;
  const repeatedRejection = await db.query(
    "select public.decide_school_payment_reversal($1,$2,'rejected','Retry reject',null) as id",
    [school,secondRequest],
  );
  assert.equal(repeatedRejection.rows[0].id,rejectionId);
  assert.equal((await db.query(
    "select status from public.payment_reversals where school_id=$1 and id=$2",
    [school,secondRequest],
  )).rows[0].status,"requested");
  console.log("PASS rejected requests remain immutable and release reserved refundable balance");

  await actor(finance);
  const thirdRequest = (await db.query(
    "select public.request_school_payment_reversal($1,$2,120,'Reenvio com documentação revisada') as id",
    [school,allocationId],
  )).rows[0].id;
  await actor(director2);
  const finalDecision = (await db.query(
    "select public.decide_school_payment_reversal($1,$2,'approved','Conferência documental concluída',$3) as id",
    [school,thirdRequest,cash],
  )).rows[0].id;
  assert.ok(finalDecision);
  const finalBalance = await db.query(
    "select amount_paid,balance from public.receivable_balances where school_id=$1 and charge_id=$2",
    [school,charge],
  );
  assert.equal(Number(finalBalance.rows[0].amount_paid),0);
  assert.equal(Number(finalBalance.rows[0].balance),250);
  const finalRefunds = await db.query(
    "select count(*)::int as n,sum(amount)::numeric(12,2)::text as total from public.cash_transactions where school_id=$1 and source_type='refund'",
    [school],
  );
  assert.equal(finalRefunds.rows[0].n,2);
  assert.equal(finalRefunds.rows[0].total,"200.00");
  console.log("PASS rejection releases reservation and a later authorized full reversal reconciles the allocation");

  await actor(secretary);
  await assert.rejects(
    db.query("select public.get_school_payment_reversal_overview($1)",[school]),
    /Only Finance or school management/i,
  );
  await assert.rejects(
    db.query("select public.request_school_payment_reversal($1,$2,1,'Sem permissão')",[school,allocationId]),
    /Only Finance or school management/i,
  );
  await actor(finance);
  await assert.rejects(
    db.query("select public.get_school_payment_reversal_overview($1)",[otherSchool]),
    /Only Finance or school management/i,
  );
  await assert.rejects(
    db.query("insert into public.payment_reversal_decisions(school_id,reversal_request_id,decision,decision_reason,decided_by) values ($1,$2,'rejected','Direct write',$3)",[school,requestId,finance]),
  );
  console.log("PASS Secretariat and cross-tenant access denied; decision records cannot be inserted directly");

  console.log(JSON.stringify({
    result:"PASS",
    scenarios:8,
    assertions:24,
    independentApproval:true,
    immutableDecisionLedger:true,
    refundCashbook:true,
    reservationsPreventOverReversal:true,
  },null,2));
} finally {
  await db.close();
}
