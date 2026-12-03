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
const year = "30000000-0000-4000-8000-000000000031";
const stageCode = "ef_1";
const stageId = "963dd22f-b339-489d-907b-dcd9c385dddf";
const classes = {
  current: "40000000-0000-4000-8000-000000000031",
  target: "40000000-0000-4000-8000-000000000032",
  full: "40000000-0000-4000-8000-000000000033",
};
const students = {
  transfer: "60000000-0000-4000-8000-000000000031",
  occupant: "60000000-0000-4000-8000-000000000032",
  inactive: "60000000-0000-4000-8000-000000000033",
};
const placements = {
  current: "70000000-0000-4000-8000-000000000031",
  occupant: "70000000-0000-4000-8000-000000000032",
  inactive: "70000000-0000-4000-8000-000000000033",
};

async function actor(userId) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
  await db.exec("set role authenticated");
}

async function transfer(studentId, classId, effectiveOn = "2026-05-15", reason = "reclassification") {
  return db.query(
    "select public.transfer_school_student_class($1,$2,$3,$4::date,$5) as placement_id",
    [school,studentId,classId,effectiveOn,reason],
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
    "insert into auth.users(id) values ($1),($2),($3)",
    [admin,secretary,finance],
  );
  await db.query(
    `insert into public.school_memberships(
      id,school_id,user_id,role,status,activated_at
    ) values
      ('80000000-0000-4000-8000-000000000031',$1,$2,'school_admin','active',now()),
      ('80000000-0000-4000-8000-000000000032',$1,$3,'secretary','active',now()),
      ('80000000-0000-4000-8000-000000000033',$1,$4,'finance','active',now())`,
    [school,admin,secretary,finance],
  );

  await db.query(
    "insert into public.academic_years(id,school_id,label,starts_on,ends_on,status) values ($1,$2,'Lifecycle 2026','2026-01-01','2026-12-31','open')",
    [year,school],
  );
  const stage = await db.query(
    "select id from public.education_stages where school_id=$1 and code=$2",
    [school,stageCode],
  );
  assert.equal(stage.rows.length,1);
  await db.query(
    `update public.education_stages
     set is_active=true,approved_by=$2,approved_at=now(),
         evaluation_policy=evaluation_policy || '{"requires_school_approval":false}'::jsonb
     where school_id=$1 and id=$3`,
    [school,admin,stage.rows[0].id],
  );

  await db.query(
    `insert into public.school_classes(
      id,school_id,academic_year_id,education_stage_id,name,section,shift,capacity,status
    ) values
      ($1,$4,$5,$6,'Current','A','morning',20,'active'),
      ($2,$4,$5,$6,'Target','A','morning',1,'active'),
      ($3,$4,$5,$6,'Full','A','morning',1,'active')`,
    [classes.current,classes.target,classes.full,school,year,stage.rows[0].id],
  );

  await db.query(
    `insert into public.students(id,school_id,full_name,birth_date,education_stage_id,record_status,enrolled_at)
     values
      ($1,$4,'Student Transfer','2018-02-10',$5,'active','2026-01-01'),
      ($2,$4,'Target Occupant','2018-03-10',$5,'active','2026-01-01'),
      ($3,$4,'Inactive Student','2018-04-10',$5,'inactive','2026-01-01')`,
    [students.transfer,students.occupant,students.inactive,school,stage.rows[0].id],
  );

  await db.query(
    `insert into public.student_class_enrollments(
      id,school_id,student_id,class_id,starts_on,status
    ) values
      ($1,$4,$5,$6,'2026-01-01','active'),
      ($2,$4,$7,$8,'2026-01-01','active'),
      ($3,$4,$9,$10,'2026-01-01','active')`,
    [
      placements.current,placements.occupant,placements.inactive,
      school,students.transfer,classes.current,
      students.occupant,classes.full,
      students.inactive,classes.current,
    ],
  );

  await actor(secretary);
  const moved = await transfer(students.transfer,classes.target);
  const newPlacementId = moved.rows[0].placement_id;
  assert.ok(newPlacementId);

  const history = await db.query(
    `select id,class_id,to_char(starts_on,'YYYY-MM-DD') as starts_on,to_char(ends_on,'YYYY-MM-DD') as ends_on,status,started_by,ended_by,
            previous_placement_id,change_reason,end_reason
     from public.student_class_enrollments
     where school_id=$1 and student_id=$2
     order by starts_on,id`,
    [school,students.transfer],
  );
  assert.equal(history.rows.length,2);
  const [oldPlacement,newPlacement] = history.rows;
  assert.equal(oldPlacement.id,placements.current);
  assert.equal(oldPlacement.class_id,classes.current);
  assert.equal(oldPlacement.status,"transferred");
  assert.equal(oldPlacement.ends_on,"2026-05-14");
  assert.equal(oldPlacement.ended_by,secretary);
  assert.equal(oldPlacement.end_reason,"reclassification");
  assert.equal(newPlacement.id,newPlacementId);
  assert.equal(newPlacement.class_id,classes.target);
  assert.equal(newPlacement.starts_on,"2026-05-15");
  assert.equal(newPlacement.status,"active");
  assert.equal(newPlacement.started_by,secretary);
  assert.equal(newPlacement.previous_placement_id,placements.current);
  assert.equal(newPlacement.change_reason,"reclassification");

  const student = await db.query(
    "select education_stage_id,record_status from public.students where school_id=$1 and id=$2",
    [school,students.transfer],
  );
  assert.equal(student.rows[0].education_stage_id,stage.rows[0].id);
  assert.equal(student.rows[0].record_status,"active");
  console.log("PASS class transfer preserves dated history, reason and operator identity");

  const sameClass = await transfer(students.transfer,classes.target,"2026-05-15","promotion");
  assert.equal(sameClass.rows[0].placement_id,newPlacementId);
  const placementCount = await db.query(
    "select count(*)::int as n from public.student_class_enrollments where school_id=$1 and student_id=$2",
    [school,students.transfer],
  );
  assert.equal(Number(placementCount.rows[0].n),2);
  console.log("PASS retry to current class is idempotent");

  await assert.rejects(
    transfer(students.transfer,classes.full,"2026-06-01","capacity_change"),
    /no available capacity/i,
  );
  const afterCapacityFailure = await db.query(
    "select count(*)::int as n from public.student_class_enrollments where school_id=$1 and student_id=$2 and status='active' and ends_on is null and class_id=$3",
    [school,students.transfer,classes.target],
  );
  assert.equal(Number(afterCapacityFailure.rows[0].n),1);
  console.log("PASS full target class rejects transfer without changing the current placement");

  await assert.rejects(
    transfer(students.transfer,classes.current,"2026-05-15","reclassification"),
    /must be after the current placement start date/i,
  );
  await assert.rejects(
    transfer(students.transfer,classes.current,"2027-01-05","reclassification"),
    /must fall within the target academic year/i,
  );
  console.log("PASS invalid movement dates are rejected");

  await assert.rejects(
    transfer(students.inactive,classes.target,"2026-06-10","administrative_correction"),
    /Only an active student/i,
  );
  console.log("PASS inactive students cannot be moved");

  await actor(finance);
  await assert.rejects(
    transfer(students.transfer,classes.current,"2026-06-10","reclassification"),
    /Only an active school administrator or secretary/i,
  );
  console.log("PASS Finance role cannot transfer a student");

  await actor(secretary);
  const directMutation = await db.query(
    "update public.student_class_enrollments set class_id=$1 where school_id=$2 and id=$3 returning id",
    [classes.current,school,newPlacementId],
  );
  assert.equal(directMutation.rows.length,0);
  const unchanged = await db.query(
    "select class_id from public.student_class_enrollments where school_id=$1 and id=$2",
    [school,newPlacementId],
  );
  assert.equal(unchanged.rows[0].class_id,classes.target);
  console.log("PASS direct placement mutation is filtered by RLS; lifecycle changes require RPC");

  const current = await db.query(
    "select count(*)::int as n from public.student_class_enrollments where school_id=$1 and student_id=$2 and status='active' and ends_on is null",
    [school,students.transfer],
  );
  assert.equal(Number(current.rows[0].n),1);

  console.log(JSON.stringify({
    result:"PASS",
    scenarios:[
      "dated class transfer and linked history",
      "operator and reason recorded",
      "idempotent same-class retry",
      "capacity enforcement with rollback",
      "effective-date validation",
      "inactive student guard",
      "finance role denial",
      "direct table mutation denied",
      "single active placement invariant",
    ],
  },null,2));
} finally {
  await db.close();
}
