import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const db=new PGlite();
const school="f43ad7c9-6e5e-4d0a-a103-12d646beb6f0";
const admin="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const finance="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const student="cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const cash="dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const charge="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const payment="ffffffff-ffff-4fff-8fff-ffffffffffff";
const overpayment="11111111-2222-4222-8222-111111111111";
let vendor;
let payable;
async function actor(user){await db.exec("reset role");await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await db.exec("set role authenticated");}
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $fn$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $fn$;create schema storage;create table storage.buckets(id text primary key,name text unique,public boolean default false,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,unique(bucket_id,name));`);
 const dir=path.join(root,"supabase","migrations");
 for(const name of (await readdir(dir)).filter(n=>n.endsWith(".sql")).sort()) await db.exec(await readFile(path.join(dir,name),"utf8"));
 await db.query("insert into auth.users(id) values ($1),($2)",[admin,finance]);
 await db.query(`insert into public.school_memberships(id,school_id,user_id,role,status,activated_at) values ('44444444-5555-4555-8555-444444444444',$1,$2,'school_admin','active',now()),('55555555-6666-4666-8666-555555555555',$1,$3,'finance','active',now())`,[school,admin,finance]);
 const stage=await db.query("select id from public.education_stages where school_id=$1 and code='ef_1'",[school]);
 await db.query("insert into public.students(id,school_id,full_name,education_stage_id,record_status) values ($1,$2,'Estudante Teste',$3,'active')",[student,school,stage.rows[0].id]);
 await db.query("insert into public.finance_categories(id,school_id,code,name,category_type) values ('66666666-7777-4777-8777-666666666666',$1,'tuition','Mensalidade','revenue')",[school]);
 await db.query("insert into public.cash_accounts(id,school_id,code,name,account_type,opening_balance,opening_balance_date,is_active) values ($1,$2,'main','Conta Principal','bank',0,'2026-01-01',true)",[cash,school]);
 await db.query(`insert into public.receivable_charges(id,school_id,student_id,category_id,competence,description,charge_type,gross_amount,due_on,status,created_by) values ($1,$2,$3,'66666666-7777-4777-8777-666666666666','2026-12-01','Mensalidade','tuition',480,'2026-12-10','draft',$4)`,[charge,school,student,admin]);
 await db.query("insert into public.payments(id,school_id,receipt_number,student_id,amount,payment_method,status,created_by) values ($1,$2,'REC-001',$3,480,'pix','pending',$4)",[payment,school,student,finance]);
 await actor(finance);
 await db.query("select public.issue_school_receivable_charge($1,$2)",[school,charge]);
 await db.query("select public.confirm_school_payment($1,$2,$3,$4::jsonb)",[school,payment,cash,JSON.stringify([{charge_id:charge,amount:480}])]);
 const bal=await db.query("select balance from public.receivable_balances where charge_id=$1",[charge]);assert.equal(Number(bal.rows[0].balance),0);
 const status=await db.query("select status from public.payments where id=$1",[payment]);assert.equal(status.rows[0].status,"confirmed");
 console.log("PASS charge issue + payment confirmation + zero balance");
 await assert.rejects(
   db.query("select public.record_school_payment($1,$2,0.01,now(),'pix',$3,$4,null)",[school,charge,cash,overpayment]),
   /exceeds|balance/i,
 );
 const rejected=await db.query("select count(*)::int as n from public.payments where school_id=$1 and provider_reference=$2",[school,overpayment]);assert.equal(rejected.rows[0].n,0);
 console.log("PASS overpayment rejected and transaction rolled back");
 await actor(admin);
  const vendorId=(await db.query("select public.create_school_vendor($1,'Fornecedor Teste',null,null,null,null) as id",[school])).rows[0].id;
  const payableId=(await db.query("select public.create_school_payable($1,$2,null,null,'Servico','2026-12-01',120,'2026-12-15') as id",[school,vendorId])).rows[0].id;
  await db.query("select public.approve_school_payable($1,$2)",[school,payableId]);
 await actor(finance);
  await db.query("select public.settle_school_payable($1,$2,120,now(),'pix',$3)",[school,payableId,cash]);
  const pb=await db.query("select balance from public.payable_balances where payable_id=$1",[payableId]);assert.equal(Number(pb.rows[0].balance),0);
 const ledger=await db.query("select direction,amount from public.cash_transactions where school_id=$1 order by direction",[school]);assert.equal(ledger.rows.length,2);assert.deepEqual(ledger.rows.map(x=>x.direction),["inflow","outflow"]);
 console.log("PASS payable settlement + cash outflow ledger");
 console.log(JSON.stringify({result:"PASS",checks:3,cashLedgerEntries:ledger.rows.length},null,2));
}finally{await db.close();}
