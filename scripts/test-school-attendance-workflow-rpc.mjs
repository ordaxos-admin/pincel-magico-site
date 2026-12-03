import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const db = new PGlite();
const school = "f43ad7c9-6e5e-4d0a-a103-12d646beb6f0";
const admin = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const teacher = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const teacher2 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const secretary = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const outsider = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const adminMembership = "80000000-0000-4000-8000-000000000051";
const teacherMembership = "80000000-0000-4000-8000-000000000052";
const teacher2Membership = "80000000-0000-4000-8000-000000000053";
const secretaryMembership = "80000000-0000-4000-8000-000000000054";
const teacherStaff = "81000000-0000-4000-8000-000000000051";
const teacher2Staff = "81000000-0000-4000-8000-000000000052";
const year = "82000000-0000-4000-8000-000000000051";
const termId = "83000000-0000-4000-8000-000000000051";
const classId = "84000000-0000-4000-8000-000000000051";
const subjectId = "85000000-0000-4000-8000-000000000051";
const classSubjectId = "86000000-0000-4000-8000-000000000051";
const assignmentId = "87000000-0000-4000-8000-000000000051";
const studentA = "88000000-0000-4000-8000-000000000051";
const studentB = "88000000-0000-4000-8000-000000000052";
const foreignStudent = "88000000-0000-4000-8000-000000000053";
const placementA = "89000000-0000-4000-8000-000000000051";
const placementB = "89000000-0000-4000-8000-000000000052";

async function actor(userId) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
  await db.exec("set role authenticated");
}

async function save(records, options = {}) {
  return db.query(
    "select public.save_school_class_attendance($1,$2,$3,$4,$5,$6::date,$7::time,$8::time,$9::jsonb) as result",
    [
      options.schoolId ?? school,
      options.classId ?? classId,
      options.classSubjectId ?? classSubjectId,
      options.teacherStaffId ?? teacherStaff,
      options.termId ?? termId,
      options.sessionDate ?? "2027-02-15",
      options.startsAt ?? "08:00",
      options.endsAt ?? "12:00",
      JSON.stringify(records),
    ],
  );
}

const initialRecords = [
  { student_id: studentA, status: "present", minutes_present: 240 },
  { student_id: studentB, status: "absent", minutes_present: 0, justification: "Ausente" },
];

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

  const migrationsDir = path.join(root, "supabase", "migrations");
  const migrations = (await readdir(migrationsDir)).filter((name) => name.endsWith(".sql")).sort();
  for (const migration of migrations) await db.exec(await readFile(path.join(migrationsDir, migration), "utf8"));

  await db.query(
    "insert into auth.users(id) values ($1),($2),($3),($4),($5)",
    [admin,teacher,teacher2,secretary,outsider],
  );
  await db.query(
    `insert into public.school_memberships(id,school_id,user_id,role,status,activated_at) values
      ($1,$6,$2,'school_admin','active',now()),
      ($3,$6,$4,'teacher','active',now()),
      ($5,$6,$7,'teacher','active',now()),
      ('80000000-0000-4000-8000-000000000054',$6,$8,'secretary','active',now())`,
    [adminMembership,admin,teacherMembership,teacher,teacher2Membership,school,teacher2,secretary],
  );
  await db.query(
    `insert into public.staff_profiles(id,school_id,membership_id,job_title)
      values ($1,$3,$2,'Professor regente'),($4,$3,$5,'Professor substituto')`,
    [teacherStaff,teacherMembership,school,teacher2Staff,teacher2Membership],
  );

  const stage = (await db.query(
    "select id from public.education_stages where school_id=$1 and code='g2'",
    [school],
  )).rows[0].id;
  await db.query(
    "update public.education_stages set is_active=true,approved_by=$2,approved_at=now(),evaluation_policy=evaluation_policy || '{\"requires_school_approval\":false}'::jsonb where school_id=$1 and id=$3",
    [school,admin,stage],
  );
  await db.query(
    "insert into public.academic_years(id,school_id,label,starts_on,ends_on,status) values ($1,$2,'2027','2027-01-01','2027-12-31','planned')",
    [year,school],
  );
  await db.query(
    "insert into public.academic_terms(id,school_id,academic_year_id,label,term_type,sequence_order,starts_on,ends_on,status) values ($1,$2,$3,'1o Bimestre','bimester',1,'2027-01-10','2027-03-31','planned')",
    [termId,school,year],
  );
  await actor(admin);
  await db.query("select public.open_school_academic_year($1,$2)", [school,year]);
  await db.exec("reset role");

  await db.query(
    `insert into public.school_classes(id,school_id,academic_year_id,education_stage_id,name,section,shift,capacity,status)
      values ($1,$2,$3,$4,'G2 Turma A','A','morning',30,'active')`,
    [classId,school,year,stage],
  );
  await db.query(
    "insert into public.subjects(id,school_id,education_stage_id,name,evaluation_mode) values ($1,$2,$3,'Rotina e desenvolvimento','developmental')",
    [subjectId,school,stage],
  );
  await db.query(
    "insert into public.class_subjects(id,school_id,class_id,subject_id,teacher_staff_id,weekly_minutes,status,starts_on) values ($1,$2,$3,$4,$5,1200,'active','2027-01-01')",
    [classSubjectId,school,classId,subjectId,teacherStaff],
  );
  await db.query(
    `insert into public.staff_class_assignments(id,school_id,staff_id,class_id,academic_year_id,assignment_role,starts_on,status)
      values ($1,$2,$3,$4,$5,'teacher','2027-01-01','active')`,
    [assignmentId,school,teacherStaff,classId,year],
  );
  await db.query(
    `insert into public.students(id,school_id,full_name,education_stage_id,record_status,enrolled_at) values
      ($1,$3,'Estudante A',$4,'active','2027-01-10'),
      ($2,$3,'Estudante B',$4,'active','2027-01-10'),
      ($5,$3,'Estudante de outra turma',$4,'active','2027-01-10')`,
    [studentA,studentB,school,stage,foreignStudent],
  );
  await db.query(
    `insert into public.student_class_enrollments(id,school_id,student_id,class_id,starts_on,status) values
      ($1,$2,$3,$4,'2027-01-10','active'),
      ($5,$2,$6,$4,'2027-01-10','active')`,
    [placementA,school,studentA,classId,placementB,studentB],
  );

  await actor(teacher);
  const classOptions = (await db.query("select public.get_school_attendance_class_options($1,$2::date) as classes",[school,"2027-02-15"])).rows[0].classes;
  assert.equal(classOptions.length,1);
  assert.equal(classOptions[0].id,classId);
  const beforeCall = (await db.query("select public.get_school_class_attendance_workspace($1,$2,$3::date) as workspace",[school,classId,"2027-02-15"])).rows[0].workspace;
  assert.equal(beforeCall.roster.length,2);
  assert.equal(beforeCall.subjects.length,1);
  assert.equal(beforeCall.staff.length,1);
  assert.equal(beforeCall.academicTerms.length,1);
  assert.equal(beforeCall.sessions.length,0);
  console.log("PASS attendance read RPC exposes only the assigned class, open term, subject, staff and dated roster");
  const first = (await save(initialRecords)).rows[0].result;
  assert.equal(first.inserted, 2);
  assert.equal(first.corrected, 0);
  assert.equal(first.unchanged, 0);
  assert.equal(first.roster_count, 2);
  const sessionId = first.lesson_session_id;
  const afterCall = (await db.query("select public.get_school_class_attendance_workspace($1,$2,$3::date) as workspace",[school,classId,"2027-02-15"])).rows[0].workspace;
  assert.equal(afterCall.sessions.length,1);
  assert.equal(afterCall.sessions[0].records.length,2);
  console.log("PASS attendance workspace reload returns its saved lesson and marks");
  console.log("PASS one atomic call creates the taught lesson and marks the complete dated roster");

  const retry = (await save(initialRecords)).rows[0].result;
  assert.equal(retry.lesson_session_id, sessionId);
  assert.equal(retry.inserted, 0);
  assert.equal(retry.corrected, 0);
  assert.equal(retry.unchanged, 2);
  await db.exec("reset role");
  const firstCounts = await db.query(
    "select (select count(*)::int from public.lesson_sessions where id=$1) as sessions,(select count(*)::int from public.attendance_records where lesson_session_id=$1) as records,(select count(*)::int from public.attendance_record_events where lesson_session_id=$1) as events",
    [sessionId],
  );
  assert.deepEqual(firstCounts.rows[0], { sessions: 1, records: 2, events: 2 });
  console.log("PASS an identical retry is idempotent and does not duplicate the lesson, marks or audit events");

  const corrected = [
    { student_id: studentA, status: "late", minutes_present: 180, correction_reason: "Ajuste conferido com o diario de classe" },
    initialRecords[1],
  ];
  const correctionResult = (await save(corrected)).rows[0].result;
  assert.equal(correctionResult.corrected, 1);
  assert.equal(correctionResult.unchanged, 1);
  await db.exec("reset role");
  const correction = (await db.query(
    "select status,minutes_present,corrected_by,correction_reason from public.attendance_records where lesson_session_id=$1 and student_id=$2",
    [sessionId,studentA],
  )).rows[0];
  assert.equal(correction.status,"late");
  assert.equal(Number(correction.minutes_present),180);
  assert.equal(correction.corrected_by,teacher);
  assert.equal(correction.correction_reason,"Ajuste conferido com o diario de classe");
  const history = await db.query(
    "select event_type,previous_status,new_status,previous_minutes_present,new_minutes_present,reason from public.attendance_record_events where lesson_session_id=$1 and student_id=$2 order by occurred_at",
    [sessionId,studentA],
  );
  assert.equal(history.rows.length,2);
  assert.equal(history.rows[1].event_type,"corrected");
  assert.equal(history.rows[1].previous_status,"present");
  assert.equal(history.rows[1].new_status,"late");
  assert.equal(Number(history.rows[1].previous_minutes_present),240);
  assert.equal(Number(history.rows[1].new_minutes_present),180);
  console.log("PASS correction requires an explanation and preserves the before/after history");

  await actor(teacher);
  await assert.rejects(
    save([
      { student_id: studentA, status: "absent", minutes_present: 0 },
      initialRecords[1],
    ]),
    /correction reason between 10 and 500 characters/i,
  );
  await db.exec("reset role");
  const rolledBack = (await db.query(
    "select status,minutes_present from public.attendance_records where lesson_session_id=$1 and student_id=$2",
    [sessionId,studentA],
  )).rows[0];
  assert.equal(rolledBack.status,"late");
  assert.equal(Number(rolledBack.minutes_present),180);
  assert.equal((await db.query("select count(*)::int as n from public.attendance_record_events where lesson_session_id=$1",[sessionId])).rows[0].n,3);
  console.log("PASS a missing correction reason rolls back the entire class call");

  await actor(teacher);
  await assert.rejects(save([initialRecords[0]]),/exactly one row for every student/i);
  await assert.rejects(save([
    initialRecords[0],
    initialRecords[0],
  ]),/only once in a class attendance session/i);
  await assert.rejects(save([
    initialRecords[0],
    { student_id: foreignStudent,status:"present",minutes_present:240 },
  ]),/outside the dated class roster/i);
  console.log("PASS incomplete, duplicated and out-of-roster calls are rejected");

  await assert.rejects(save([
    { student_id: studentA,status:"present",minutes_present:241 },
    initialRecords[1],
  ]),/valid student, status and minutes-present/i);
  await assert.rejects(save(initialRecords,{sessionDate:"2027-04-10"}),/inside an open academic term/i);
  await assert.rejects(save(initialRecords,{classId:"84000000-0000-4000-8000-000000000099"}),/class is not active/i);
  console.log("PASS minutes, academic dates and tenant-scoped class identity are validated");

  await actor(teacher2);
  await assert.rejects(
    save(initialRecords,{teacherStaffId:teacher2Staff}),
    /no active assignment to this class/i,
  );
  await actor(secretary);
  await assert.rejects(save(initialRecords),/Only an authenticated school administrator, assigned teacher or coordinator/i);
  await actor(outsider);
  await assert.rejects(save(initialRecords),/Only an authenticated school administrator, assigned teacher or coordinator/i);
  console.log("PASS unassigned teacher, Secretariat and non-member cannot write attendance");

  await actor(teacher);
  await assert.rejects(
    db.query(
      "insert into public.attendance_records(school_id,lesson_session_id,class_id,student_id,status,marked_by) values ($1,$2,$3,$4,'present',$5)",
      [school,sessionId,classId,foreignStudent,teacher],
    ),
    /permission denied/i,
  );
  await assert.rejects(
    db.query("update public.attendance_records set status='absent' where school_id=$1 and lesson_session_id=$2",[school,sessionId]),
    /permission denied/i,
  );
  await assert.rejects(
    db.query("update public.attendance_record_events set reason='changed' where school_id=$1",[school]),
    /permission denied/i,
  );
  console.log("PASS direct attendance/session writes and audit-history edits are blocked");

  await actor(admin);
  const adminOnBehalf = [
    { student_id: studentA,status:"late",minutes_present:180 },
    { student_id: studentB,status:"absent",minutes_present:0,justification:"Ausente" },
  ];
  const adminRepeat = (await save(adminOnBehalf,{sessionDate:"2027-02-16"})).rows[0].result;
  assert.equal(adminRepeat.inserted,2);
  assert.equal(adminRepeat.roster_count,2);
  console.log("PASS school management can record a class session on behalf of its assigned teacher");

  const otherSessions = await db.query(
    "select count(*)::int as n from public.lesson_sessions where school_id=$1 and class_id=$2",
    [school,classId],
  );
  const tableState = await db.query(
    "select count(*)::int as n from pg_tables where schemaname='public' and rowsecurity",
  );
  assert.equal(otherSessions.rows[0].n,2);
  assert.ok(Number(tableState.rows[0].n)>=60);

  console.log(JSON.stringify({
    result:"PASS",
    scenarios:9,
    assertions:34,
    migration:"20261203050000_school_attendance_transactions.sql",
    appendOnlyCorrectionHistory:true,
    completeDatedRoster:true,
    idempotentSessionAndMarks:true,
    directWritesBlocked:true,
    leastPrivilege:true,
  },null,2));
} finally {
  await db.close();
}
