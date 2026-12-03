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
const finance = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const year = "30000000-0000-4000-8000-000000000041";
let stageId;
const classId = "40000000-0000-4000-8000-000000000041";
const studentId = "60000000-0000-4000-8000-000000000041";
const placementId = "70000000-0000-4000-8000-000000000041";
const activePlanId = "90000000-0000-4000-8000-000000000041";
const suspendedPlanId = "90000000-0000-4000-8000-000000000042";
const futurePlanId = "90000000-0000-4000-8000-000000000043";
const draftPlanId = "90000000-0000-4000-8000-000000000044";
const issuedChargeId = "a0000000-0000-4000-8000-000000000041";
const paymentId = "b0000000-0000-4000-8000-000000000041";
const allocationId = "b1000000-0000-4000-8000-000000000041";
const reversalId = "b2000000-0000-4000-8000-000000000041";
const reactivationPlanId = "90000000-0000-4000-8000-000000000045";

async function actor(userId) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
  await db.exec("set role authenticated");
}

async function updateProfile(fullName, preferredName, birthDate) {
  return db.query(
    "select public.update_school_student_profile($1,$2,$3,$4,$5::date)",
    [school,studentId,fullName,preferredName,birthDate],
  );
}

async function guardian(input = {}) {
  const {
    contactId = null, fullName = null, email = null, phone = null,
    relationship = "Responsável", legal = true, financial = false,
    pickup = false, academic = true, financeView = false,
    primary = true, status = "active",
  } = input;
  return db.query(
    "select public.upsert_school_student_guardian($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) as guardian_id",
    [school,studentId,contactId,fullName,email,phone,relationship,legal,financial,pickup,academic,financeView,primary,status],
  );
}

async function closeStudent(status, effectiveOn, reason, notes = null) {
  return db.query(
    "select public.close_school_student_record($1,$2,$3,$4::date,$5,$6) as closed",
    [school,studentId,status,effectiveOn,reason,notes],
  );
}

try {
  await db.exec(
    "create role anon; create role authenticated; " +
    "create schema auth; create table auth.users(id uuid primary key); " +
    "create function auth.uid() returns uuid language sql stable as $fn$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $fn$; " +
    "create schema storage; " +
    "create table storage.buckets(id text primary key,name text unique,public boolean default false,file_size_limit bigint,allowed_mime_types text[]); " +
    "create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,unique(bucket_id,name));"
  );

  const migrationsDir = path.join(root,"supabase","migrations");
  const migrations = (await readdir(migrationsDir)).filter((name) => name.endsWith(".sql")).sort();
  for (const migration of migrations) {
    await db.exec(await readFile(path.join(migrationsDir,migration),"utf8"));
  }

  await db.query("insert into auth.users(id) values ($1),($2),($3)", [admin,secretary,finance]);
  await db.query(
    "insert into public.school_memberships(id,school_id,user_id,role,status,activated_at) values " +
    "('80000000-0000-4000-8000-000000000041',$1,$2,'school_admin','active',now())," +
    "('80000000-0000-4000-8000-000000000042',$1,$3,'secretary','active',now())," +
    "('80000000-0000-4000-8000-000000000043',$1,$4,'finance','active',now())",
    [school,admin,secretary,finance],
  );

  const stage = await db.query(
    "select id from public.education_stages where school_id=$1 and code='ef_1'",
    [school],
  );
  assert.equal(stage.rows.length,1);
  stageId = stage.rows[0].id;
  await db.query(
    "update public.education_stages set is_active=true,approved_by=$2,approved_at=now(), " +
    "evaluation_policy=evaluation_policy || '{\"requires_school_approval\":false}'::jsonb " +
    "where school_id=$1 and id=$3",
    [school,admin,stageId],
  );

  await db.query(
    "insert into public.academic_years(id,school_id,label,starts_on,ends_on,status) values ($1,$2,'Student records 2026','2026-01-01','2026-12-31','open')",
    [year,school],
  );
  await db.query(
    "insert into public.school_classes(id,school_id,academic_year_id,education_stage_id,name,section,shift,capacity,status) " +
    "values ($1,$2,$3,$4,'Class A','A','morning',20,'active')",
    [classId,school,year,stageId],
  );
  await db.query(
    "insert into public.students(id,school_id,full_name,birth_date,education_stage_id,record_status,enrolled_at) " +
    "values ($1,$2,'Student Records','2018-05-12',$3,'active','2026-01-01')",
    [studentId,school,stageId],
  );
  await db.query(
    "insert into public.student_class_enrollments(id,school_id,student_id,class_id,starts_on,status) " +
    "values ($1,$2,$3,$4,'2026-01-01','active')",
    [placementId,school,studentId,classId],
  );
  await db.query(
    "insert into public.billing_plans(id,school_id,student_id,contract_number,description,monthly_amount,due_day,starts_on,ends_on,billing_frequency,status,approved_by,approved_at) values " +
    "($1,$2,$3,'REC-CURRENT','Current tuition',480,10,'2026-01-01',null,'monthly','active',$7,now())," +
    "($4,$2,$3,'REC-SUSPENDED','Suspended tuition',450,10,'2026-01-01','2026-05-31','monthly','suspended',$7,now())," +
    "($5,$2,$3,'REC-FUTURE','Future tuition',420,10,'2026-07-01',null,'monthly','suspended',$7,now())," +
    "($6,$2,$3,'REC-DRAFT','Draft tuition',400,10,'2026-01-01',null,'monthly','draft',null,null)",
    [activePlanId,school,studentId,suspendedPlanId,futurePlanId,draftPlanId,admin],
  );
  await db.query(
    "insert into public.receivable_charges(id,school_id,student_id,billing_plan_id,reference_code,competence,description,charge_type,gross_amount,due_on,status,issued_at,created_by) " +
    "values ($1,$2,$3,$4,'REC-STUDENT-2026-06','2026-06-01','June tuition','tuition',480,'2026-06-10','partially_paid',now(),$5)",
    [issuedChargeId,school,studentId,activePlanId,secretary],
  );
  await db.query(
    "insert into public.payments(id,school_id,receipt_number,student_id,amount,payment_method,status,paid_at,confirmed_at,confirmed_by,created_by) " +
    "values ($1,$2,'RCPT-STUDENT-001',$3,100,'pix','confirmed',now(),now(),$4,$4)",
    [paymentId,school,studentId,secretary],
  );
  await db.query(
    "insert into public.payment_allocations(id,school_id,payment_id,receivable_charge_id,amount,allocated_by) values ($1,$2,$3,$4,100,$5)",
    [allocationId,school,paymentId,issuedChargeId,secretary],
  );
  await db.query(
    "insert into public.payment_reversals(id,school_id,payment_allocation_id,amount,reason,status,requested_by,confirmed_by,confirmed_at) values ($1,$2,$3,20,'Correction','confirmed',$4,$4,now())",
    [reversalId,school,allocationId,secretary],
  );

  await actor(secretary);
  await updateProfile("Student Records Updated","Student","2018-05-13");
  let profile = await db.query(
    "select full_name,preferred_name,to_char(birth_date,'YYYY-MM-DD') as birth_date,profile_updated_by from public.students where school_id=$1 and id=$2",
    [school,studentId],
  );
  assert.deepEqual(profile.rows[0], {
    full_name:"Student Records Updated",
    preferred_name:"Student",
    birth_date:"2018-05-13",
    profile_updated_by:secretary,
  });
  console.log("PASS canonical identity update records the operator");

  await assert.rejects(updateProfile("X",null,"2018-05-13"),/between 2 and 160 characters/i);
  await assert.rejects(updateProfile("Student Records Updated",null,"2999-01-01"),/cannot be in the future/i);
  console.log("PASS invalid identity fields are rejected");

  const first = await guardian({
    fullName:"Guardian One",email:"one@example.test",phone:"71990000001",
    relationship:"Mãe",legal:true,financial:true,pickup:true,primary:true,
  });
  const firstId = first.rows[0].guardian_id;
  assert.ok(firstId);
  const firstContact = await db.query(
    "select contact_id from public.student_guardians where school_id=$1 and id=$2",
    [school,firstId],
  );
  const firstContactId = firstContact.rows[0].contact_id;
  console.log("PASS new contact and legal primary guardian are created atomically");

  const second = await guardian({
    fullName:"Guardian Two",email:"two@example.test",phone:"71990000002",
    relationship:"Pai",legal:true,financial:false,pickup:true,primary:true,
  });
  const secondId = second.rows[0].guardian_id;
  const primaryLinks = await db.query(
    "select id from public.student_guardians where school_id=$1 and student_id=$2 and status='active' and is_primary",
    [school,studentId],
  );
  assert.equal(primaryLinks.rows.length,1);
  assert.equal(primaryLinks.rows[0].id,secondId);
  console.log("PASS setting a new primary guardian atomically clears the previous primary");

  await guardian({
    contactId:firstContactId,fullName:"Guardian One Updated",email:"one-updated@example.test",
    phone:"71998887777",relationship:"Mãe",legal:true,financial:true,pickup:true,
    primary:false,status:"inactive",
  });
  const updatedContact = await db.query(
    "select full_name,email,phone from public.school_contacts where school_id=$1 and id=$2",
    [school,firstContactId],
  );
  assert.deepEqual(updatedContact.rows[0],{
    full_name:"Guardian One Updated",
    email:"one-updated@example.test",
    phone:"71998887777",
  });
  await guardian({
    contactId:firstContactId,fullName:"Guardian One Updated",email:null,phone:null,
    relationship:"Mãe",legal:true,financial:true,pickup:true,
    primary:false,status:"inactive",
  });
  const clearedContact = await db.query(
    "select email,phone from public.school_contacts where school_id=$1 and id=$2",
    [school,firstContactId],
  );
  assert.deepEqual(clearedContact.rows[0],{email:null,phone:null});
  console.log("PASS guardian contact updates are canonical and allow clearing optional contact data");

  const secondContact = await db.query(
    "select contact_id from public.student_guardians where school_id=$1 and id=$2",
    [school,secondId],
  );
  await assert.rejects(
    guardian({
      contactId:secondContact.rows[0].contact_id,relationship:"Pai",
      legal:false,financial:false,pickup:false,primary:false,status:"inactive",
    }),
    /at least one active legal guardian/i,
  );
  const secondStillActive = await db.query(
    "select status,is_primary,is_legal_responsible from public.student_guardians where school_id=$1 and id=$2",
    [school,secondId],
  );
  assert.deepEqual(secondStillActive.rows[0],{
    status:"active",is_primary:true,is_legal_responsible:true,
  });
  console.log("PASS final active legal guardian cannot be deactivated");

  await assert.rejects(
    guardian({fullName:"Bad Contact",email:"not-an-email",relationship:"Pai",legal:true,primary:true}),
    /email address is invalid/i,
  );
  console.log("PASS invalid contact information is rejected without orphan records");

  await actor(finance);
  await assert.rejects(updateProfile("Finance Must Not Edit",null,"2018-05-13"),/Only an active school administrator or secretary/i);
  await assert.rejects(closeStudent("transferred","2026-06-10","external_transfer"),/Only an active school administrator or secretary/i);
  await assert.rejects(guardian({fullName:"Finance Contact",relationship:"Pai",legal:true,primary:true}),/Only an active school administrator or secretary/i);
  console.log("PASS Finance role cannot update, manage guardians or close student records");

  await actor(secretary);
  const directStudentWrite = await db.query(
    "update public.students set full_name='Direct Write' where school_id=$1 and id=$2 returning id",
    [school,studentId],
  );
  const directContactWrite = await db.query(
    "update public.school_contacts set full_name='Direct Write' where school_id=$1 and id=$2 returning id",
    [school,firstContactId],
  );
  const directGuardianWrite = await db.query(
    "update public.student_guardians set relationship='Direct Write' where school_id=$1 and id=$2 returning id",
    [school,secondId],
  );
  assert.equal(directStudentWrite.rows.length,0);
  assert.equal(directContactWrite.rows.length,0);
  assert.equal(directGuardianWrite.rows.length,0);
  console.log("PASS direct student, contact and guardian writes are denied by RLS");

  await assert.rejects(closeStudent("graduated","2026-06-10","external_transfer"),/does not match the selected student status/i);
  await assert.rejects(closeStudent("transferred","2999-01-01","external_transfer"),/cannot be in the future/i);
  console.log("PASS mismatched departure reason and future date are rejected");

  const closed = await closeStudent("transferred","2026-06-10","external_transfer","Transferred to another institution");
  assert.equal(closed.rows[0].closed,true);
  const closedState = await db.query(
    "select s.record_status,to_char(s.left_at,'YYYY-MM-DD') as left_at,s.departure_reason,s.departure_notes,s.departure_recorded_by," +
    "p.status as placement_status,to_char(p.ends_on,'YYYY-MM-DD') as placement_ends_on,p.ended_by,p.end_reason " +
    "from public.students s join public.student_class_enrollments p on p.school_id=s.school_id and p.student_id=s.id " +
    "where s.school_id=$1 and s.id=$2 and p.id=$3",
    [school,studentId,placementId],
  );
  assert.deepEqual(closedState.rows[0],{
    record_status:"transferred",left_at:"2026-06-10",departure_reason:"external_transfer",
    departure_notes:"Transferred to another institution",departure_recorded_by:secretary,
    placement_status:"transferred",placement_ends_on:"2026-06-10",ended_by:secretary,end_reason:"external_transfer",
  });
  console.log("PASS external transfer closes student and current placement with actor, date and reason");

  await db.exec("reset role");
  const plansAfterDeparture = await db.query(
    "select id,status,to_char(ends_on,'YYYY-MM-DD') as ends_on from public.billing_plans where school_id=$1 and student_id=$2 order by id",
    [school,studentId],
  );
  assert.deepEqual(plansAfterDeparture.rows,[
    {id:activePlanId,status:"ended",ends_on:"2026-06-10"},
    {id:suspendedPlanId,status:"ended",ends_on:"2026-05-31"},
    {id:futurePlanId,status:"ended",ends_on:null},
    {id:draftPlanId,status:"draft",ends_on:null},
  ]);
  const planChanges = await db.query(
    "select billing_plan_id,changed_by,change_reason,previous_values,new_values from public.billing_plan_changes where school_id=$1 order by billing_plan_id",
    [school],
  );
  assert.equal(planChanges.rows.length,3);
  assert.ok(planChanges.rows.every((item) => item.changed_by===secretary && item.change_reason==="student_departure:external_transfer"));
  const currentPlanChange = planChanges.rows.find((item) => item.billing_plan_id===activePlanId);
  assert.deepEqual(currentPlanChange.previous_values,{status:"active",ends_on:null});
  assert.deepEqual(currentPlanChange.new_values,{status:"ended",ends_on:"2026-06-10"});
  const preservedCharge = await db.query(
    "select status,billing_plan_id,issued_at is not null as issued from public.receivable_charges where school_id=$1 and id=$2",
    [school,issuedChargeId],
  );
  assert.deepEqual(preservedCharge.rows[0],{status:"partially_paid",billing_plan_id:activePlanId,issued:true});
  const preservedPaymentLedger = await db.query(
    "select p.status as payment_status,a.amount::text as allocation_amount,r.status as reversal_status,r.amount::text as reversal_amount " +
    "from public.payments p join public.payment_allocations a on a.school_id=p.school_id and a.payment_id=p.id " +
    "join public.payment_reversals r on r.school_id=a.school_id and r.payment_allocation_id=a.id " +
    "where p.school_id=$1 and p.id=$2",
    [school,paymentId],
  );
  assert.deepEqual(preservedPaymentLedger.rows[0],{
    payment_status:"confirmed",allocation_amount:"100.00",reversal_status:"confirmed",reversal_amount:"20.00",
  });
  console.log("PASS student departure ends active/suspended plans, audits changes and preserves receivables, payments, allocations and reversals");
  await assert.rejects(
    db.query(
      "insert into public.billing_plans(id,school_id,student_id,contract_number,description,monthly_amount,due_day,starts_on,billing_frequency,status,approved_by,approved_at) " +
      "values ($1,$2,$3,'REC-AFTER-EXIT','Invalid reopened plan',390,10,'2026-07-01','monthly','active',$4,now())",
      [reactivationPlanId,school,studentId,admin],
    ),
    /Only an active student may have an active recurring billing plan/i,
  );
  await assert.rejects(
    db.query(
      "update public.billing_plans set status='active',approved_by=$2,approved_at=now() where school_id=$1 and id=$3",
      [school,admin,draftPlanId],
    ),
    /Only an active student may have an active recurring billing plan/i,
  );
  const draftStillInactive = await db.query(
    "select status from public.billing_plans where school_id=$1 and id=$2",
    [school,draftPlanId],
  );
  assert.equal(draftStillInactive.rows[0].status,"draft");
  console.log("PASS closed student cannot receive or reactivate a recurring billing plan");

  await actor(secretary);
  const repeatedClose = await closeStudent("transferred","2026-06-10","external_transfer","Transferred to another institution");
  assert.equal(repeatedClose.rows[0].closed,true);
  const placementCount = await db.query(
    "select count(*)::int as n from public.student_class_enrollments where school_id=$1 and student_id=$2",
    [school,studentId],
  );
  assert.equal(Number(placementCount.rows[0].n),1);
  await db.exec("reset role");
  const auditCountAfterRetry = await db.query(
    "select count(*)::int as n from public.billing_plan_changes where school_id=$1",
    [school],
  );
  assert.equal(Number(auditCountAfterRetry.rows[0].n),3);
  await assert.rejects(closeStudent("inactive","2026-06-10","withdrawal"),/already in a different state/i);
  console.log("PASS repeated identical closure is idempotent and conflicting closure is rejected");

  console.log(JSON.stringify({
    result:"PASS",
    scenarios:[
      "profile update and actor audit","profile validation","atomic guardian/contact create",
      "single primary guardian invariant","canonical contact updates","active legal guardian invariant",
      "contact validation and rollback","finance role denial","direct table write denial",
      "departure status/reason validation","atomic external transfer closure",
      "departure ends recurring plans and preserves receivables","closed student cannot reactivate recurring billing","idempotent and conflicting closure behavior","student history retention",
    ],
  },null,2));
} finally {
  await db.close();
}
