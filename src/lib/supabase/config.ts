export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );
}

export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
    );
  }

  return { url, publishableKey };
}

/**
 * Keeps every portal available for presentation while no real backend is configured.
 * Once both public Supabase settings exist, live authentication becomes the default.
 * SCHOOL_DEMO_MODE=true can still force the fictional demo in a configured environment.
 */
export function isSchoolDemoMode(): boolean {
  return process.env.SCHOOL_DEMO_MODE === "true" || !isSupabaseConfigured();
}
