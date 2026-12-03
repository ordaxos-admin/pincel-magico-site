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
const guardians = [
  "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  "ffffffff-ffff-4fff-8fff-ffffffffffff",
  "11111111-2222-4222-8222-111111111111",
  "22222222-3333-4333-8333-222222222222"
];
const year = "30000000-0000-4000-8000-000000000001";
const classes = {
  a: "40000000-0000-4000-8000-000000000001",
  b: "40000000-0000-4000-8000-000000000002",
  c: "40000000-0000-4000-8000-000000000003",
  d: "40000000-0000-4000-8000-000000000004"
};
const ids = {
  enrollmentA: "50000000-0000-4000-8000-000000000001",
  enrollmentB: "50000000-0000-4000-8000-000000000002",
  enrollmentC: "50000000-0000-4000-8000-000000000003",
  enrollmentD: "50000000-0000-4000-8000-000000000004",
  enrollmentE: "50000000-0000-4000-8000-000000000005",
  existingStudent: "60000000-0000-4000-8000-000000000001",
  existingPlacement: "70000000-0000-4000-8000-000000000001"
};

async function actor(userId) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
  await db.exec("set role authenticated");
}
async function addContact(contactId, userId, name) {
  await db.query(
    "insert into public.school_contacts(id,school_id,portal_user_id,full_name,contact_status) values ($1,$2,$3,$4,'active')",
    [contactId, school, userId, name]
  );
}
async function addEnrollment(enrollmentId, protocol, fullName, classId, studentId = null) {
  await db.query(
    `insert into public.enrollments(
      id,school_id,protocol_number,academic_year_id,education_stage_id,
      requested_class_id,student_id,applicant_full_name,applicant_birth_date,status
    ) values ($1,$2,$3,$4,(select id from public.education_stages where school_id=$2 and code='ef_1'),$5,$6,$7,'2018-05-10','documents_review')`,
    [enrollmentId, school, protocol, year, classId, studentId, fullName]
  );
}
async function linkGuardian(enrollmentId, contactId, legal = true, financial = true, primary = true) {
  await db.query(
    `insert into public.enrollment_contacts(
      school_id,enrollment_id,contact_id,relationship,
      is_legal_responsible,is_financial_responsible,is_primary
    ) values ($1,$2,$3,'responsible',$4,$5,$6)`,
    [school,enrollmentId,contactId,legal,financial,primary]
  );
}
async function addVerifiedDocument(enrollmentId, docId, type, suffix) {
  await db.query(
    `insert into public.student_documents(
      id,school_id,enrollment_id,document_type,storage_object_key,original_file_name,
      mime_type,size_bytes,sha256,status,uploaded_by,uploaded_at,reviewed_by,reviewed_at
    ) values (
      $1,$2,$3,$4,$5,$6,'application/pdf',1024,$7,'verified',$8,now(),$8,now()
    )`,
    [
      docId,school,enrollmentId,type,
      `schools/${school}/enrollments/${enrollmentId}/documents/${docId}/${suffix}.pdf`,
      suffix + ".pdf","a".repeat(64),admin
    ]
  );
}
async function confirm(enrollmentId, classId, startDate = "2026-01-05") {
  return db.query(
    "select public.confirm_school_enrollment($1,$2,$3,$4::date) as student_id",
    [school,enrollmentId,classId,startDate]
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
    "insert into auth.users(id) values ($1),($2),($3),($4),($5),($6),($7),($8)",
    [admin,secretary,finance,...guardians]
  );
  await db.query(
    `insert into public.school_memberships(id,school_id,user_id,role,status,activated_at)
     values
     ('80000000-0000-4000-8000-000000000001',$1,$2,'school_admin','active',now()),
     ('80000000-0000-4000-8000-000000000002',$1,$3,'secretary','active',now()),
     ('80000000-0000-4000-8000-000000000003',$1,$4,'finance','active',now())`,
    [school,admin,secretary,finance]
  );

  await db.query(
    `insert into public.academic_years(id,school_id,label,starts_on,ends_on,status)
     values ($1,$2,'2026','2026-01-01','2026-12-31','open')`,
    [year,school]
  );
  const seededStage = await db.query(
    "select id from public.education_stages where school_id=$1 and code='ef_1'",
    [school]
  );
  assert.equal(seededStage.rows.length,1);
  await db.query(
    `update public.education_stages
     set is_active=true,approved_by=$2,approved_at=now(),
         evaluation_policy=evaluation_policy || '{"requires_school_approval":false}'::jsonb
     where school_id=$1 and id=$3`,
    [school,admin,seededStage.rows[0].id]
  );
  await db.query(
    `insert into public.school_classes(
      id,school_id,academic_year_id,education_stage_id,name,section,shift,capacity,status
    ) values
      ($1,$2,$3,$4,'Class A','A','morning',1,'active'),
      ($5,$2,$3,$4,'Class B','A','morning',1,'active'),
      ($6,$2,$3,$4,'Class C','A','morning',1,'active'),
      ($7,$2,$3,$4,'Class D','A','morning',2,'active')`,
    [classes.a,school,year,seededStage.rows[0].id,classes.b,classes.c,classes.d]
  );

  await db.query(
    `insert into public.school_settings(school_id,setting_key,setting_value,updated_by)
     values ($1,'enrollment.required_document_types',$2::jsonb,$3)`,
    [school,JSON.stringify(["birth_certificate","identity_document"]),admin]
  );

  await addContact("90000000-0000-4000-8000-000000000001",guardians[0],"Guardian A");
  await addContact("90000000-0000-4000-8000-000000000002",guardians[1],"Guardian B");
  await addContact("90000000-0000-4000-8000-000000000003",guardians[2],"Guardian C");
  await addContact("90000000-0000-4000-8000-000000000004",guardians[3],"Guardian D");
  await addContact("90000000-0000-4000-8000-000000000005",guardians[4],"Guardian E");

  // Case A: new student, two verified required documents and one optional pending document.
  await addEnrollment(ids.enrollmentA,"2026-001","Student A",classes.a);
  await linkGuardian(ids.enrollmentA,"90000000-0000-4000-8000-000000000001");
  await addVerifiedDocument(ids.enrollmentA,"a0000000-0000-4000-8000-000000000001","birth_certificate","birth-a");
  await addVerifiedDocument(ids.enrollmentA,"a0000000-0000-4000-8000-000000000002","identity_document","identity-a");
  await db.query(
    `insert into public.student_documents(
      id,school_id,enrollment_id,document_type,storage_object_key,original_file_name,
      status,uploaded_by
    ) values (
      'a0000000-0000-4000-8000-000000000003',$1,$2,'other',
      $4,'pending.pdf','pending_upload',$3
    )`,
    [school,ids.enrollmentA,admin,`schools/${school}/enrollments/${ids.enrollmentA}/documents/optional/pending.pdf`]
  );

  await actor(secretary);
  const first = await confirm(ids.enrollmentA,classes.a);
  const studentA = first.rows[0].student_id;
  assert.ok(studentA);
  const stateA = await db.query(
    "select status,student_id,requested_class_id,reviewed_by,confirmed_at from public.enrollments where id=$1",
    [ids.enrollmentA]
  );
  assert.equal(stateA.rows[0].status,"confirmed");
  assert.equal(stateA.rows[0].student_id,studentA);
  assert.equal(stateA.rows[0].requested_class_id,classes.a);
  assert.equal(stateA.rows[0].reviewed_by,secretary);
  assert.ok(stateA.rows[0].confirmed_at);

  const guardiansA = await db.query(
    "select contact_id,is_legal_responsible,is_financial_responsible,can_view_finance,is_primary from public.student_guardians where school_id=$1 and student_id=$2",
    [school,studentA]
  );
  assert.equal(guardiansA.rows.length,1);
  assert.equal(guardiansA.rows[0].is_legal_responsible,true);
  assert.equal(guardiansA.rows[0].can_view_finance,true);
  assert.equal(guardiansA.rows[0].is_primary,true);

  const movedDocs = await db.query(
    "select count(*)::int as n from public.student_documents where student_id=$1 and enrollment_id is null and status='verified'",
    [studentA]
  );
  assert.equal(Number(movedDocs.rows[0].n),2);
  const pendingDocs = await db.query(
    "select count(*)::int as n from public.student_documents where enrollment_id=$1 and status='pending_upload' and student_id is null",
    [ids.enrollmentA]
  );
  assert.equal(Number(pendingDocs.rows[0].n),1);

  const retry = await confirm(ids.enrollmentA,classes.b,"2026-02-01");
  assert.equal(retry.rows[0].student_id,studentA);
  const placementA = await db.query(
    "select count(*)::int as n from public.student_class_enrollments where enrollment_id=$1",
    [ids.enrollmentA]
  );
  assert.equal(Number(placementA.rows[0].n),1);
  console.log("PASS new student, guardian links, document transfer and idempotent retry");

  // Case B: required document policy blocks confirmation until all types are verified.
  await addEnrollment(ids.enrollmentB,"2026-002","Student B",classes.b);
  await linkGuardian(ids.enrollmentB,"90000000-0000-4000-8000-000000000002");
  await addVerifiedDocument(ids.enrollmentB,"b0000000-0000-4000-8000-000000000001","birth_certificate","birth-b");
  await assert.rejects(confirm(ids.enrollmentB,classes.b),/not verified.*identity_document/i);
  const noStudentB = await db.query(
    "select count(*)::int as n from public.students where full_name='Student B'"
  );
  assert.equal(Number(noStudentB.rows[0].n),0);
  await addVerifiedDocument(ids.enrollmentB,"b0000000-0000-4000-8000-000000000002","identity_document","identity-b");
  const studentB = (await confirm(ids.enrollmentB,classes.b)).rows[0].student_id;
  assert.ok(studentB);
  console.log("PASS missing required documents block all writes; confirmation succeeds after verification");

  // Case C: class capacity is enforced under a row lock and failure rolls back all changes.
  await addEnrollment(ids.enrollmentC,"2026-003","Student C",classes.a);
  await linkGuardian(ids.enrollmentC,"90000000-0000-4000-8000-000000000003");
  await addVerifiedDocument(ids.enrollmentC,"c0000000-0000-4000-8000-000000000001","birth_certificate","birth-c");
  await addVerifiedDocument(ids.enrollmentC,"c0000000-0000-4000-8000-000000000002","identity_document","identity-c");
  await assert.rejects(confirm(ids.enrollmentC,classes.a),/reached its capacity/i);
  const noStudentC = await db.query(
    "select count(*)::int as n from public.students where full_name='Student C'"
  );
  assert.equal(Number(noStudentC.rows[0].n),0);
  const stillPendingC = await db.query("select status from public.enrollments where id=$1",[ids.enrollmentC]);
  assert.equal(stillPendingC.rows[0].status,"documents_review");
  console.log("PASS class capacity enforced with atomic rollback");

  // Case D: the K-12 enrollment workflow requires an active legal guardian.
  await addEnrollment(ids.enrollmentD,"2026-004","Student D",classes.c);
  await linkGuardian(ids.enrollmentD,"90000000-0000-4000-8000-000000000004",false,false,false);
  await addVerifiedDocument(ids.enrollmentD,"d0000000-0000-4000-8000-000000000001","birth_certificate","birth-d");
  await addVerifiedDocument(ids.enrollmentD,"d0000000-0000-4000-8000-000000000002","identity_document","identity-d");
  await assert.rejects(confirm(ids.enrollmentD,classes.c),/legal guardian/i);
  const noStudentD = await db.query(
    "select count(*)::int as n from public.students where full_name='Student D'"
  );
  assert.equal(Number(noStudentD.rows[0].n),0);
  console.log("PASS enrollment without an active legal guardian is rejected");

  // Case E: re-enrolling an existing student ends the previous class placement and keeps history.
  await db.exec("reset role");
  await db.query(
    `insert into public.students(id,school_id,full_name,birth_date,education_stage_id,record_status,enrolled_at)
     values ($1,$2,'Student E','2018-05-10',$3,'active','2024-01-01')`,
    [ids.existingStudent,school,seededStage.rows[0].id]
  );
  // Fixture-only historical placement: bypass the application role because
  // direct authenticated writes are intentionally denied by the lifecycle migration.
  await db.exec("reset role");
  await db.query(
    `insert into public.student_class_enrollments(id,school_id,student_id,class_id,starts_on,status)
     values ($1,$2,$3,$4,'2026-01-05','active')`,
    [ids.existingPlacement,school,ids.existingStudent,classes.c]
  );
  await actor(admin);
  await addEnrollment(ids.enrollmentE,"2026-005","Student E",classes.d,ids.existingStudent);
  await linkGuardian(ids.enrollmentE,"90000000-0000-4000-8000-000000000005");
  await addVerifiedDocument(ids.enrollmentE,"e0000000-0000-4000-8000-000000000001","birth_certificate","birth-e");
  await addVerifiedDocument(ids.enrollmentE,"e0000000-0000-4000-8000-000000000002","identity_document","identity-e");
  const existingId = (await confirm(ids.enrollmentE,classes.d,"2026-07-01")).rows[0].student_id;
  assert.equal(existingId,ids.existingStudent);
  const history = await db.query(
    "select class_id,starts_on,ends_on,status from public.student_class_enrollments where student_id=$1 order by starts_on",
    [ids.existingStudent]
  );
  assert.equal(history.rows.length,2);
  assert.equal(history.rows[0].ends_on.toISOString().slice(0,10),"2026-06-30");
  assert.equal(history.rows[0].status,"transferred");
  assert.equal(history.rows[1].class_id,classes.d);
  assert.equal(history.rows[1].ends_on,null);
  console.log("PASS re-enrollment preserves dated class history");

  await actor(finance);
  await assert.rejects(
    db.query(
      "select public.confirm_school_enrollment($1,$2,$3,$4::date)",
      [school,ids.enrollmentC,classes.a,"2026-01-05"]
    ),
    /only an active school administrator or secretary/i
  );
  console.log("PASS finance role cannot confirm student enrollment");

  console.log(JSON.stringify({
    result:"PASS",
    scenarios:[
      "new student and guardian creation",
      "verified document transfer",
      "idempotent retry",
      "missing document fail-closed",
      "class capacity rollback",
      "legal guardian requirement",
      "existing student re-enrollment",
      "dated class history",
      "least-privilege role denial"
    ]
  },null,2));
} finally {
  await db.close();
}
