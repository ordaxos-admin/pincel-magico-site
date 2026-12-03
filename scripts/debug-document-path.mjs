import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
try {
  const key = "schools/f43ad7c9-6e5e-4d0a-a103-12d646beb6f0/enrollments/50000000-0000-4000-8000-000000000001/documents/a0000000-0000-4000-8000-000000000001/birth-a.pdf";
  const result = await db.query(`
    select
      left($1,1) <> '/' as no_leading_slash,
      position(chr(92) in $1) = 0 as no_backslash,
      position('..' in $1) = 0 as no_dotdot,
      position('%2e' in lower($1)) = 0 as no_encoded_dot,
      position('%2f' in lower($1)) = 0 as no_encoded_slash,
      position('%5c' in lower($1)) = 0 as no_encoded_backslash,
      position('://' in $1) = 0 as no_url_scheme,
      position('?' in $1) = 0 as no_query,
      position('#' in $1) = 0 as no_fragment
  `, [key]);
  console.log(JSON.stringify(result.rows,null,2));
} finally { await db.close(); }
