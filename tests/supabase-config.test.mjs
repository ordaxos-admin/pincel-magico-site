import test from "node:test";
import assert from "node:assert/strict";
import { isSchoolDemoMode, isSupabaseConfigured } from "../src/lib/supabase/config.ts";

function withEnvironment(values, run) {
  const keys = [
    "NODE_ENV",
    "SCHOOL_DEMO_MODE",
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  ];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

  for (const key of keys) {
    if (Object.hasOwn(values, key)) process.env[key] = values[key];
    else delete process.env[key];
  }

  try {
    run();
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}

test("defaults to open demo mode without Supabase, including production previews", () => {
  withEnvironment({ NODE_ENV: "production" }, () => {
    assert.equal(isSupabaseConfigured(), false);
    assert.equal(isSchoolDemoMode(), true);
  });
});

test("a partial Supabase configuration cannot disable the open demo", () => {
  withEnvironment({
    NODE_ENV: "production",
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  }, () => {
    assert.equal(isSupabaseConfigured(), false);
    assert.equal(isSchoolDemoMode(), true);
  });
});

test("complete Supabase configuration selects live mode by default", () => {
  withEnvironment({
    NODE_ENV: "production",
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  }, () => {
    assert.equal(isSupabaseConfigured(), true);
    assert.equal(isSchoolDemoMode(), false);
  });
});

test("explicit demo mode keeps all portals available alongside configured Supabase", () => {
  withEnvironment({
    NODE_ENV: "production",
    SCHOOL_DEMO_MODE: "true",
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  }, () => {
    assert.equal(isSupabaseConfigured(), true);
    assert.equal(isSchoolDemoMode(), true);
  });
});
