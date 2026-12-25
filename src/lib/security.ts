import { pool } from "@/db";

/**
 * Włącza Row Level Security na tabelach z danymi wrażliwymi i tworzy polityki
 * dla ról Supabase (anon / authenticated). Własne zapytania aplikacji działają
 * jako właściciel tabel, więc RLS ich nie ogranicza.
 *
 * Uruchamiane best-effort z /api/telegram/setup – można też wykonać ręcznie
 * w SQL Editorze Supabase (treść polityk jest identyczna).
 */
const SENSITIVE_TABLES = [
  "users",
  "owners",
  "properties",
  "property_images",
  "bookings",
  "availability",
  "pricing_rules",
  "payments",
  "payment_methods",
  "payment_events",
  "reviews",
  "notifications",
  "settings",
  "telegram_admins",
  "telegram_sessions",
  "telegram_updates",
];

const PUBLIC_READ_TABLES = ["properties", "property_images", "amenities", "property_amenities", "reviews"];

export async function applyRowLevelSecurity(): Promise<{ enabled: string[]; policies: string[] }> {
  const enabled: string[] = [];
  const policies: string[] = [];
  const client = await pool.connect();
  try {
    await client.query("begin");

    // Czy w bazie istnieją role Supabase?
    const roles = await client.query<{ rolname: string }>(
      "select rolname from pg_roles where rolname in ('anon','authenticated')",
    );
    const roleNames = roles.rows.map((r) => r.rolname);

    for (const table of SENSITIVE_TABLES) {
      await client.query(`alter table if exists ${table} enable row level security`);
      enabled.push(table);
    }

    for (const role of roleNames) {
      // publiczny odczyt opublikowanych ofert i opinii
      for (const table of PUBLIC_READ_TABLES) {
        const condition =
          table === "properties" ? "status = 'published'" : table === "reviews" ? "status = 'published'" : "true";
        await client.query(`drop policy if exists "public_read_${table}" on ${table}`);
        await client.query(
          `create policy "public_read_${table}" on ${table} for select to ${role} using (${condition})`,
        );
      }

      // gość może utworzyć rezerwację i opinię, ale nie może ich czytać hurtowo
      await client.query(`drop policy if exists "public_insert_bookings" on bookings`);
      await client.query(`create policy "public_insert_bookings" on bookings for insert to ${role} with check (true)`);
      await client.query(`drop policy if exists "public_insert_reviews" on reviews`);
      await client.query(
        `create policy "public_insert_reviews" on reviews for insert to ${role} with check (status = 'pending')`,
      );

      policies.push(`${role}: public_read + insert_bookings + insert_reviews`);
    }

    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    console.error("[security] RLS setup failed", error);
  } finally {
    client.release();
  }
  return { enabled, policies };
}
