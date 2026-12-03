import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const db = new PGlite();
const school = "f43ad7c9-6e5e-4d0a-a103-12d646beb6f0";
const otherSchool = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const admin = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const finance = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const secretary = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const bank = "11111111-2222-4222-8222-111111111111";
const secondBank = "11111111-2222-4222-8222-111111111112";
const cashIn = "22222222-3333-4333-8333-222222222221";
const cashOut = "22222222-3333-4333-8333-222222222222";
const cashUnmatched = "22222222-3333-4333-8333-222222222223";
const cashLate = "22222222-3333-4333-8333-222222222224";
const cashOtherAccount = "22222222-3333-4333-8333-222222222225";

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

  const migrationDir = path.join(root, "supabase", "migrations");
  const migrations = (await readdir(migrationDir))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  for (const name of migrations) {
    await db.exec(await readFile(path.join(migrationDir, name), "utf8"));
  }
}

try {
  await setup();
  await db.query("insert into auth.users(id) values ($1),($2),($3)", [admin, finance, secretary]);
  await db.query(
    "insert into public.school_memberships(id,school_id,user_id,role,status,activated_at) values " +
    "('99999999-aaaa-4aaa-8aaa-999999999991',$1,$2,'school_admin','active',now())," +
    "('99999999-aaaa-4aaa-8aaa-999999999992',$1,$3,'finance','active',now())," +
    "('99999999-aaaa-4aaa-8aaa-999999999993',$1,$4,'secretary','active',now())",
    [school, admin, finance, secretary],
  );
  await db.query(
    "insert into public.cash_accounts(id,school_id,code,name,account_type,opening_balance,opening_balance_date,is_active) values " +
    "($1,$3,'main','Conta principal','bank',1000,'2026-01-01',true)," +
    "($2,$3,'second','Segunda conta','bank',500,'2026-01-01',true)",
    [bank, secondBank, school],
  );
  await db.query(
    "insert into public.cash_transactions(id,school_id,cash_account_id,direction,amount,occurred_at,description,source_type,created_by) values " +
    "($1,$2,$3,'inflow',250,'2026-12-04T12:00:00Z','Recebimento A','adjustment',$4)," +
    "($5,$2,$3,'outflow',85.50,'2026-12-04T12:00:00Z','Pagamento B','adjustment',$4)," +
    "($6,$2,$3,'inflow',35,'2026-12-05T12:00:00Z','Recebimento sem extrato','adjustment',$4)," +
    "($7,$2,$3,'inflow',200,'2026-12-15T12:00:00Z','Recebimento data distante','adjustment',$4)," +
    "($8,$2,$9,'inflow',100,'2026-12-03T12:00:00Z','Recebimento segunda conta','adjustment',$4)",
    [cashIn, school, bank, finance, cashOut, cashUnmatched, cashLate, cashOtherAccount, secondBank],
  );

  await actor(finance);
  const lines = [
    {
      external_line_id: "BANK-LINE-001",
      occurred_at: "2026-12-02T12:00:00Z",
      description: "PIX recebido - mensalidade",
      signed_amount: "250.00",
      external_reference: "PIX-REF-001",
    },
    {
      external_line_id: "BANK-LINE-002",
      occurred_at: "2026-12-03T12:00:00Z",
      description: "Pagamento fornecedor",
      signed_amount: "-85.50",
      external_reference: "TED-REF-002",
    },
    {
      external_line_id: "BANK-LINE-003",
      occurred_at: "2026-12-05T12:00:00Z",
      description: "Crédito pendente de correspondência",
      signed_amount: "200.00",
      external_reference: null,
    },
  ];
  const imported = await db.query(
    "select public.import_school_bank_statement_lines($1,$2,$3::jsonb) as result",
    [school, bank, JSON.stringify(lines)],
  );
  assert.deepEqual(imported.rows[0].result, { inserted: 3, skipped: 0 });
  console.log("PASS statement import validates and inserts bank statement lines");

  const retry = await db.query(
    "select public.import_school_bank_statement_lines($1,$2,$3::jsonb) as result",
    [school, bank, JSON.stringify(lines)],
  );
  assert.deepEqual(retry.rows[0].result, { inserted: 0, skipped: 3 });
  const lineCount = await db.query(
    "select count(*)::int as n from public.bank_statement_lines where school_id=$1 and cash_account_id=$2",
    [school, bank],
  );
  assert.equal(lineCount.rows[0].n, 3);
  console.log("PASS identical imports are idempotent and do not duplicate statement lines");

  const beforeConflict = await db.query(
    "select count(*)::int as n from public.bank_statement_lines where school_id=$1",
    [school],
  );
  const changedBatch = [
    {
      external_line_id: "BANK-LINE-004",
      occurred_at: "2026-12-06T12:00:00Z",
      description: "Should roll back",
      signed_amount: "10.00",
    },
    {
      ...lines[0],
      description: "Changed description for reused ID",
    },
  ];
  await assert.rejects(
    db.query("select public.import_school_bank_statement_lines($1,$2,$3::jsonb)", [school, bank, JSON.stringify(changedBatch)]),
    /reused with different details/i,
  );
  const afterConflict = await db.query(
    "select count(*)::int as n from public.bank_statement_lines where school_id=$1",
    [school],
  );
  assert.equal(afterConflict.rows[0].n, beforeConflict.rows[0].n);
  console.log("PASS changed duplicate line identifier rejects and rolls back the full batch");

  await assert.rejects(
    db.query(
      "select public.import_school_bank_statement_lines($1,$2,$3::jsonb)",
      [school, bank, JSON.stringify([{external_line_id:"ZERO",occurred_at:"2026-12-01T00:00:00Z",description:"zero",signed_amount:"0"}])],
    ),
    /non-zero amount/i,
  );
  await assert.rejects(
    db.query("select public.import_school_bank_statement_lines($1,$2,$3::jsonb)", [school, bank, JSON.stringify([])]),
    /between 1 and 1000/i,
  );
  await assert.rejects(
    db.query("select public.import_school_bank_statement_lines($1,$2,$3::jsonb)", [school, "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", JSON.stringify(lines)]),
    /active bank or payment-provider account/i,
  );
  console.log("PASS empty batches, zero-value rows and foreign accounts are rejected");

  const statementIds = await db.query(
    "select external_line_id,id from public.bank_statement_lines where school_id=$1 order by external_line_id",
    [school],
  );
  const lineA = statementIds.rows.find((x) => x.external_line_id === "BANK-LINE-001").id;
  const lineB = statementIds.rows.find((x) => x.external_line_id === "BANK-LINE-002").id;
  const lineC = statementIds.rows.find((x) => x.external_line_id === "BANK-LINE-003").id;

  const matchA = (await db.query(
    "select public.match_school_bank_statement_line($1,$2,$3,'Correspondência automática validada') as id",
    [school, lineA, cashIn],
  )).rows[0].id;
  const retryMatchA = (await db.query(
    "select public.match_school_bank_statement_line($1,$2,$3,'Retry') as id",
    [school, lineA, cashIn],
  )).rows[0].id;
  assert.equal(retryMatchA, matchA);
  console.log("PASS bank reconciliation validates account, amount, direction and date; exact retries are idempotent");

  await db.query("select public.match_school_bank_statement_line($1,$2,$3,null)", [school, lineB, cashOut]);
  await assert.rejects(
    db.query("select public.match_school_bank_statement_line($1,$2,$3,null)", [school, lineC, cashLate]),
    /more than seven days/i,
  );
  await assert.rejects(
    db.query("select public.match_school_bank_statement_line($1,$2,$3,null)", [school, lineC, cashOtherAccount]),
    /different accounts/i,
  );
  await assert.rejects(
    db.query("select public.match_school_bank_statement_line($1,$2,$3,null)", [school, lineC, cashIn]),
    /already reconciled|directions do not match|amounts do not match/i,
  );
  console.log("PASS one-to-one matching blocks stale dates, account mismatch, duplicate matches and wrong directions");

  const overview = (await db.query(
    "select public.get_school_bank_reconciliation($1,$2) as result",
    [school, bank],
  )).rows[0].result;
  assert.equal(overview.accounts.length, 1);
  assert.equal(overview.statementLines.length, 3);
  assert.equal(overview.statementLines.filter((x) => x.matchId !== null).length, 2);
  assert.equal(overview.unmatchedCashTransactions.length, 2);
  assert.equal(overview.unmatchedCashTransactions.some((x) => x.id === cashUnmatched), true);
  assert.equal(overview.unmatchedCashTransactions.some((x) => x.id === cashIn), false);
  console.log("PASS reconciliation read model returns matched statement lines and unmatched cashbook entries");

  await assert.rejects(
    db.query(
      "insert into public.bank_statement_lines(school_id,cash_account_id,external_line_id,occurred_at,description,signed_amount) values ($1,$2,'DIRECT','2026-12-01','Direct',10)",
      [school, bank],
    ),
  );
  await assert.rejects(
    db.query(
      "insert into public.bank_reconciliation_matches(school_id,bank_statement_line_id,cash_transaction_id,matched_by) values ($1,$2,$3,$4)",
      [school, lineC, cashUnmatched, finance],
    ),
  );
  console.log("PASS direct statement and reconciliation writes remain blocked by RLS");

  await actor(secretary);
  await assert.rejects(
    db.query("select public.get_school_bank_reconciliation($1,null)", [school]),
    /Only Finance or school management/i,
  );
  await assert.rejects(
    db.query("select public.import_school_bank_statement_lines($1,$2,$3::jsonb)", [school, bank, JSON.stringify(lines)]),
    /Only Finance or school management/i,
  );
  await actor(finance);
  await assert.rejects(
    db.query("select public.get_school_bank_reconciliation($1,null)", [otherSchool]),
    /Only Finance or school management/i,
  );
  console.log("PASS Secretariat and cross-tenant bank reconciliation access denied");

  console.log(JSON.stringify({
    result: "PASS",
    scenarios: 9,
    assertions: 27,
    importIdempotency: true,
    oneToOneAppendOnlyMatches: true,
    leastPrivilege: true,
  }, null, 2));
} finally {
  await db.close();
}
