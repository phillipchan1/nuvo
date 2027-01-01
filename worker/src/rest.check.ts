// The SPA's own supabase-js builder, through src/lib/workerRoute.ts, against the
// Worker's PostgREST subset on PGlite + Better Auth.
// Run: node --experimental-strip-types worker/src/rest.check.ts
//
// Proves the wire, not a model of it: every call below is a real
// `supabase.from()` / `.rpc()` chain the app makes, and B's bearer can never
// read, change or point at A's rows.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { PGlite } from "@electric-sql/pglite";
import {
  CompiledQuery,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type DatabaseConnection,
  type Driver,
  type QueryResult,
} from "kysely";
import { createAuth } from "./auth.ts";
import { applyIsolationSchema } from "./isolationDb.ts";
import { makePgliteSql } from "./pgliteSql.ts";
import { installRequestIoForTests } from "./requestIo.ts";
import { resetRestCatalogForTests } from "./rest.ts";
import { HYPERDRIVE_BYPASS, resetWriteFreshnessForTests } from "./writeFreshness.ts";
import { updateAccount } from "./calendar/store.ts";
import { workerRoute } from "../../src/lib/workerRoute.ts";
import app from "./index.ts";

const fails: string[] = [];
let checks = 0;
function ok(cond: unknown, msg: string) {
  checks++;
  if (!cond) fails.push(msg);
}

class PGliteConnection implements DatabaseConnection {
  client: PGlite;
  constructor(client: PGlite) {
    this.client = client;
  }
  async executeQuery<O>(compiled: CompiledQuery): Promise<QueryResult<O>> {
    const result = await this.client.query<O>(compiled.sql, [...compiled.parameters]);
    return { rows: result.rows as O[], numAffectedRows: BigInt(result.affectedRows ?? 0) };
  }
  async *streamQuery(): AsyncIterableIterator<QueryResult<never>> {
    throw new Error("streamQuery is not supported on PGlite");
  }
}

class PGliteDriver implements Driver {
  client: PGlite;
  constructor(client: PGlite) {
    this.client = client;
  }
  async init(): Promise<void> {}
  async acquireConnection(): Promise<DatabaseConnection> {
    return new PGliteConnection(this.client);
  }
  async beginTransaction(connection: DatabaseConnection): Promise<void> {
    await connection.executeQuery(CompiledQuery.raw("BEGIN"));
  }
  async commitTransaction(connection: DatabaseConnection): Promise<void> {
    await connection.executeQuery(CompiledQuery.raw("COMMIT"));
  }
  async rollbackTransaction(connection: DatabaseConnection): Promise<void> {
    await connection.executeQuery(CompiledQuery.raw("ROLLBACK"));
  }
  async releaseConnection(): Promise<void> {}
  async destroy(): Promise<void> {}
}

const db = new PGlite();
await applyIsolationSchema(db);
// Prod Neon is Supabase's own public schema (pg_dump); the preview's neon.sql
// lacks the sync columns. Add the ones this suite exercises.
await db.exec(`
  ALTER TABLE tasks ADD COLUMN IF NOT EXISTS field_ts JSONB NOT NULL DEFAULT '{}'::jsonb;
  ALTER TABLE task_labels ADD COLUMN IF NOT EXISTS field_ts JSONB NOT NULL DEFAULT '{}'::jsonb;
  ALTER TABLE sprints ADD COLUMN IF NOT EXISTS field_ts JSONB NOT NULL DEFAULT '{}'::jsonb;
  ALTER TABLE external_events ADD COLUMN IF NOT EXISTS raw JSONB;
`);
resetRestCatalogForTests();
const sql = makePgliteSql(db);
// rest.ts sends every statement through `unsafe`; keep them to hold the cache rule below.
const sent: string[] = [];
const rawUnsafe = (sql as unknown as { unsafe: (text: string, params?: unknown[]) => Promise<unknown> }).unsafe;
Object.assign(sql, {
  unsafe: (text: string, params?: unknown[]) => {
    sent.push(text);
    return rawUnsafe(text, params);
  },
});
const kysely = new Kysely({
  dialect: {
    createAdapter: () => new PostgresAdapter(),
    createDriver: () => new PGliteDriver(db),
    createIntrospector: (k) => new PostgresIntrospector(k),
    createQueryCompiler: () => new PostgresQueryCompiler(),
  },
});

const env: Record<string, string> = {
  DATABASE_URL: "postgresql://neondb@ep-prod.us-east-1.aws.neon.tech/nuvo",
  BETTER_AUTH_SECRET: "rest-check-secret-32-bytes-long!!!",
  BETTER_AUTH_URL: "http://localhost:8787",
  ENVIRONMENT: "local",
};

const restoreIo = installRequestIoForTests(() => {
  const auth = createAuth(env as never, { db: kysely, type: "postgres" });
  return { sql, auth, close: async () => {} };
});

const WORKER = "http://localhost:8787";
const SUPABASE = "https://example.supabase.co";

async function call(path: string, init: RequestInit = {}, extraEnv: Record<string, string> = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Origin", WORKER);
  return app.request(`${WORKER}${path}`, { ...init, headers }, { ...env, ...extraEnv });
}

async function signIn(email: string): Promise<{ token: string; id: string }> {
  await call("/api/auth/email-otp/send-verification-otp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, type: "sign-in" }),
  });
  const otp = (
    await db.query<{ value: string }>(
      `SELECT value FROM verification WHERE identifier = $1 ORDER BY "expiresAt" DESC LIMIT 1`,
      [`sign-in-otp-${email}`],
    )
  ).rows[0]?.value.split(":")[0];
  const res = await call("/api/auth/sign-in/email-otp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, otp }),
  });
  const body = (await res.json()) as { token?: string; user?: { id?: string } };
  ok(res.status === 200 && body.token?.includes("."), `sign-in ${email}: signed token`);
  return { token: body.token ?? "", id: body.user?.id ?? "" };
}

/** The app's client, as `src/lib/supabase.ts` builds it with the flag on. */
let frozen = false;
function clientFor(token: string | null): SupabaseClient {
  const routed: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const target = workerRoute(url, SUPABASE, `${WORKER}/api`);
    if (!target) throw new Error(`not routed: ${url}`);
    const req = new Request(target, init);
    if (token) req.headers.set("Authorization", `Bearer ${token}`);
    else req.headers.delete("Authorization");
    req.headers.delete("apikey");
    return app.request(req, undefined, { ...env, ...(frozen ? { MAINTENANCE_WRITE_FREEZE: "1" } : {}) });
  };
  return createClient(SUPABASE, "anon-key", {
    global: { fetch: routed },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

// --- route mapping -----------------------------------------------------------
ok(workerRoute(`${SUPABASE}/rest/v1/tasks?select=*`, SUPABASE, `${WORKER}/api`) === `${WORKER}/api/rest/v1/tasks?select=*`, "route: PostgREST → /api/rest/v1");
ok(workerRoute(`${SUPABASE}/functions/v1/task-mirror`, SUPABASE, `${WORKER}/api`) === `${WORKER}/functions/v1/task-mirror`, "route: function → Worker twin");
ok(workerRoute(`${SUPABASE}/functions/v1/stripe-checkout`, SUPABASE, `${WORKER}/api`) === `${WORKER}/functions/v1/stripe-checkout`, "route: billing → Worker twin (inert until the flip)");
ok(workerRoute(`${SUPABASE}/auth/v1/token`, SUPABASE, `${WORKER}/api`) === null, "route: GoTrue untouched");
ok(workerRoute(`https://elsewhere.test/rest/v1/tasks`, SUPABASE, `${WORKER}/api`) === null, "route: other origins untouched");
ok(workerRoute(`${SUPABASE}/rest/v1/tasks`, SUPABASE, "") === null, "route: flag off → nothing rerouted");

// --- sessions ----------------------------------------------------------------
const a = await signIn("rest-a@example.test");
const b = await signIn("rest-b@example.test");
const A = clientFor(a.token);
const B = clientFor(b.token);
const anon = clientFor(null);

const unauth = await anon.from("tasks").select("*");
ok(unauth.error?.code === "PGRST301", `unauth: PGRST301 (${unauth.error?.code})`);

// --- A builds a small life ---------------------------------------------------
const domainId = crypto.randomUUID();
const projectId = crypto.randomUUID();
const labelId = crypto.randomUUID();
const taskId = crypto.randomUUID();
const stepId = crypto.randomUUID();
{
  const d = await A.from("domains").insert({ id: domainId, user_id: a.id, name: "Work", color: "#123456" });
  ok(!d.error, `A insert domain: ${d.error?.message}`);
  const p = await A.from("projects").insert({ id: projectId, name: "Launch", domain_id: domainId }).select("id").single();
  ok(p.data?.id === projectId, `A insert project → single: ${p.error?.message}`);
  const l = await A.from("labels").insert({ id: labelId, name: "deep" });
  ok(!l.error, `A insert label: ${l.error?.message}`);
  // The outbox's insert: upsert + ignoreDuplicates on the client-minted id.
  const t = await A.from("tasks").upsert(
    {
      id: taskId, title: "Write the brief", status: "planned", project_id: projectId,
      do_date: "2026-10-29", start_time: "2026-10-29T16:00:00Z", duration_minutes: 30,
      field_ts: { title: "2026-10-29T15:00:00.000Z" },
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  ok(!t.error, `A outbox insert task: ${t.error?.message}`);
  const again = await A.from("tasks").upsert({ id: taskId, title: "dupe" }, { onConflict: "id", ignoreDuplicates: true });
  ok(!again.error, "A replayed insert: ignored, not an error");
  const tl = await A.from("task_labels").upsert({ task_id: taskId, label_id: labelId }, { onConflict: "task_id,label_id", ignoreDuplicates: true });
  ok(!tl.error, `A label the task: ${tl.error?.message}`);
  const s = await A.from("tasks").insert({ id: stepId, title: "Outline", status: "planned", parent_task_id: taskId });
  ok(!s.error, `A add a step: ${s.error?.message}`);
}

// --- reads: the app's own queries --------------------------------------------
{
  const row = await A.from("tasks").select("*, task_labels(label_id)").eq("id", taskId).single();
  ok(row.data?.user_id === a.id, "A read own task");
  ok(row.data?.do_date === "2026-10-29", `date stays a date: ${row.data?.do_date}`);
  ok(typeof row.data?.start_time === "string" && row.data.start_time.startsWith("2026-10-29T16:00:00"), `timestamp keeps its offset: ${row.data?.start_time}`);
  ok(Array.isArray(row.data?.task_labels) && row.data.task_labels[0]?.label_id === labelId, "embed task_labels(label_id)");
  const stamped = row.data?.field_ts as Record<string, string> | undefined;
  ok(stamped?.title === "2026-10-29T15:00:00.000Z", "insert keeps the outbox's own field_ts");
  ok(typeof stamped?.status === "string", "insert stamps the unstamped fields (stamp_unstamped_field_ts)");

  const day = await A.from("tasks").select("*, task_labels(label_id)")
    .eq("do_date", "2026-10-29").in("status", ["planned", "done"]).is("parent_task_id", null)
    .order("sort_order").order("created_at");
  ok(day.data?.length === 1 && day.data[0].id === taskId, `useTasks day query: ${day.error?.message ?? day.data?.length}`);

  const ranged = await A.from("tasks").select("id")
    .not("start_time", "is", null).gte("start_time", "2026-10-29T00:00:00Z").lt("start_time", "2026-10-30T00:00:00Z");
  ok(ranged.data?.length === 1, `scheduled range (timestamptz compare): ${ranged.error?.message ?? ranged.data?.length}`);

  const steps = await A.from("tasks").select("id").eq("parent_task_id", taskId).neq("status", "trashed");
  ok(steps.data?.length === 1 && steps.data[0].id === stepId, "steps of a task");

  const paged = await A.from("tasks").select("*").neq("status", "trashed").is("parent_task_id", null)
    .order("sort_order").order("created_at").order("id").range(0, 0);
  ok(paged.data?.length === 1, "range() pages");

  const search = await A.from("tasks").select("id").or("title.ilike.%brief%,notes.ilike.%brief%");
  ok(search.data?.length === 1, `or() + ilike: ${search.error?.message ?? search.data?.length}`);

  const none = await A.from("tasks").select("*").eq("id", crypto.randomUUID()).maybeSingle();
  ok(!none.error && none.data === null, "maybeSingle on nothing → null");
  const notOne = await A.from("tasks").select("*").eq("id", crypto.randomUUID()).single();
  ok(notOne.error?.code === "PGRST116", `single on nothing → PGRST116 (${notOne.error?.code})`);

  const nest = await A.from("initiatives").select("*, key_results(*)").order("sort_order");
  ok(!nest.error, `initiatives + key_results embed: ${nest.error?.message}`);

  const bad = await A.from("tasks").select("nope");
  ok(bad.error?.code === "42703", `unknown column → 42703 (${bad.error?.code})`);
  const unknownTable = await A.from("users").select("*");
  ok(unknownTable.error && unknownTable.status === 404, "tables outside the policy do not exist here");

  const readAtRes = await call(`/api/rest/v1/tasks?select=id&id=eq.${taskId}`, {
    headers: { Authorization: `Bearer ${a.token}` },
  });
  ok(readAtRes.ok && /^\d{4}-\d{2}-\d{2}T/.test(readAtRes.headers.get("x-read-at") ?? ""), "GET exposes X-Read-At");
  ok(readAtRes.headers.get("x-nuvo-delta") == null, "a full GET is not a delta");
}

// --- delta reads: additive, owner-scoped, deletes via the identity set ------
{
  const since = "2020-01-01T00:00:00.000Z";
  const deltaRes = await call(
    `/api/rest/v1/tasks?select=id,title&id=eq.${taskId}&nuvo_since=${encodeURIComponent(since)}`,
    { headers: { Authorization: `Bearer ${a.token}`, Prefer: "nuvo-delta" } },
  );
  ok(deltaRes.status === 200, `delta GET: ${deltaRes.status}`);
  ok(deltaRes.headers.get("x-nuvo-delta") === "1", "delta GET sets X-Nuvo-Delta");
  const delta = (await deltaRes.json()) as { updated?: { id: string; title: string }[]; ids?: string[]; read_at?: string; reset?: boolean };
  ok(delta.reset !== true, "a small delta is not a reset");
  ok(Array.isArray(delta.updated) && delta.updated.some((r) => r.id === taskId), "delta.updated carries the changed row");
  ok(Array.isArray(delta.ids) && delta.ids.includes(taskId), "delta.ids includes the live identity");
  ok(typeof delta.read_at === "string" && /^\d{4}-\d{2}-\d{2}T/.test(delta.read_at), "delta.read_at is an ISO timestamp");

  const future = "2099-01-01T00:00:00.000Z";
  const quietRes = await call(
    `/api/rest/v1/tasks?select=id,title&id=eq.${taskId}&nuvo_since=${encodeURIComponent(future)}`,
    { headers: { Authorization: `Bearer ${a.token}`, Prefer: "nuvo-delta" } },
  );
  const quiet = (await quietRes.json()) as { updated?: unknown[]; ids?: string[] };
  ok(Array.isArray(quiet.updated) && quiet.updated.length === 0, "a cursor in the future updates nothing");
  ok(Array.isArray(quiet.ids) && quiet.ids.includes(taskId), "…but still names every live id (delete detection)");

  const ignored = await call(`/api/rest/v1/tasks?select=id&id=eq.${taskId}&nuvo_since=${encodeURIComponent(since)}`, {
    headers: { Authorization: `Bearer ${a.token}` },
  });
  const ignoredBody = (await ignored.json()) as unknown;
  ok(Array.isArray(ignoredBody), "without Prefer: nuvo-delta, nuvo_since is reserved and the body stays a PostgREST array");

  const bDelta = await call(
    `/api/rest/v1/tasks?select=id&id=eq.${taskId}&nuvo_since=${encodeURIComponent(since)}`,
    { headers: { Authorization: `Bearer ${b.token}`, Prefer: "nuvo-delta" } },
  );
  const bBody = (await bDelta.json()) as { updated?: unknown[]; ids?: string[] };
  ok(Array.isArray(bBody.ids) && bBody.ids.length === 0, "B's delta does not name A's task");
  ok(Array.isArray(bBody.updated) && bBody.updated.length === 0, "B's delta does not carry A's row");

  const missingSince = await call(`/api/rest/v1/tasks?select=id`, {
    headers: { Authorization: `Bearer ${a.token}`, Prefer: "nuvo-delta" },
  });
  const missingBody = (await missingSince.json()) as { code?: string };
  ok(missingBody.code === "PGRST100", `delta without nuvo_since is a 400 (${missingBody.code})`);

  const evtAcct = await db.query<{ id: string }>(
    `INSERT INTO calendar_accounts (user_id, provider, email, sync_direction)
     VALUES ($1, 'google', 'delta-cal@example.test', 'read_only') RETURNING id`,
    [a.id],
  );
  const evtId = crypto.randomUUID();
  await db.query(
    `INSERT INTO external_events (id, user_id, account_id, calendar_id, provider_event_id, title, start_at, end_at)
     VALUES ($1, $2, $3, 'primary', 'evt-delta', 'Delta meeting', '2026-10-26T17:00:00Z', '2026-10-26T18:00:00Z')`,
    [evtId, a.id, evtAcct.rows[0].id],
  );
  const evtDelta = await call(
    `/api/rest/v1/external_events?select=id,title&id=eq.${evtId}&nuvo_since=${encodeURIComponent(since)}`,
    { headers: { Authorization: `Bearer ${a.token}`, Prefer: "nuvo-delta" } },
  );
  const evtBody = (await evtDelta.json()) as { updated?: { id: string }[]; ids?: string[] };
  ok(Array.isArray(evtBody.ids) && evtBody.ids.includes(evtId), "event delta names the live id");
  ok(Array.isArray(evtBody.updated) && evtBody.updated.some((r) => r.id === evtId), "event delta carries last_synced_at rows");

  await A.from("event_domain_routing").upsert(
    { event_key: "acct:delta", domain_id: domainId, routed_at: "2026-10-26T17:00:00Z" },
    { onConflict: "user_id,event_key" },
  );
  const routeDelta = await call(
    `/api/rest/v1/event_domain_routing?select=event_key,domain_id&nuvo_since=${encodeURIComponent(since)}`,
    { headers: { Authorization: `Bearer ${a.token}`, Prefer: "nuvo-delta" } },
  );
  const routeBody = (await routeDelta.json()) as { updated?: { event_key: string }[]; ids?: string[] };
  ok(Array.isArray(routeBody.ids) && routeBody.ids.includes("acct:delta"), "routing delta identities by event_key");
  ok(Array.isArray(routeBody.updated) && routeBody.updated.some((r) => r.event_key === "acct:delta"), "routing delta carries routed_at rows");
}

// --- B cannot see, change, delete, or point at A's rows ---------------------
{
  const list = await B.from("tasks").select("*");
  ok(!list.error && !(list.data ?? []).some((r) => r.id === taskId), "B list: no A rows");
  const byId = await B.from("tasks").select("*").eq("id", taskId).maybeSingle();
  ok(byId.data === null, "B by id: nothing");
  const embedded = await B.from("task_labels").select("*").eq("task_id", taskId);
  ok((embedded.data ?? []).length === 0, "B task_labels of A's task: nothing");

  const upd = await B.from("tasks").update({ title: "hijacked" }).eq("id", taskId).select("id");
  ok(!upd.error && (upd.data ?? []).length === 0, "B update A's task: zero rows");
  const merge = await B.from("tasks").upsert({ id: taskId, title: "hijacked" }, { onConflict: "id" });
  ok(merge.error == null || merge.error.code === "23505", "B merge-upsert onto A's id: no write");
  const del = await B.from("tasks").delete().eq("id", taskId);
  ok(!del.error, "B delete A's task: no error, no effect");
  const still = await A.from("tasks").select("title").eq("id", taskId).single();
  ok(still.data?.title === "Write the brief", `A's task untouched by B: ${still.data?.title}`);

  const forged = await B.from("tasks").insert({ title: "as A", user_id: a.id });
  ok(forged.error?.code === "42501", `B insert as A: 42501 (${forged.error?.code})`);
  const plant = await B.from("tasks").insert({ title: "into A's project", project_id: projectId });
  ok(plant.error?.code === "42501", `B FK into A's project: 42501 (${plant.error?.code})`);
  const tag = await B.from("task_labels").insert({ task_id: taskId, label_id: labelId });
  ok(tag.error?.code === "42501", `B label A's task: 42501 (${tag.error?.code})`);
  const patch = await B.rpc("apply_patch", { p_table: "tasks", p_match: { id: taskId }, p_patch: { title: "x" }, p_field_ts: {} });
  ok((patch.data as { matched?: number } | null)?.matched === 0, "B apply_patch on A's id: matched 0");
  const remind = await B.from("reminders").insert({ target_kind: "task", target_id: taskId });
  ok(remind.error?.code === "42501", `B reminder on A's task: 42501 (${remind.error?.code})`);

  // Production's shape: a contact and an event belong to the calendar account they came from.
  const acct = await db.query<{ id: string }>(
    `INSERT INTO calendar_accounts (user_id, provider, email, sync_direction)
     VALUES ($1, 'google', 'a-cal@example.test', 'read_only') RETURNING id`,
    [a.id],
  );
  const accountId = acct.rows[0].id;
  await db.query(
    `INSERT INTO contacts_directory (user_id, account_id, source, email, display_name)
     VALUES ($1, $2, 'google', 'secret-a@example.test', 'Secret A')`,
    [a.id, accountId],
  );
  const mine = await A.rpc("contacts", { search: "secret" });
  ok((mine.data as { email: string }[] | null)?.some((c) => c.email === "secret-a@example.test"), `A contacts: own address book ${JSON.stringify(mine.data ?? mine.error)}`);
  const theirs = await B.rpc("contacts", { search: "secret" });
  ok(!(theirs.data as { email: string }[] | null)?.some((c) => c.email === "secret-a@example.test"), "B contacts: not A's");
  await db.query(
    `INSERT INTO external_events (user_id, account_id, calendar_id, provider_event_id, title, start_at, end_at, raw)
     VALUES ($1, $2, 'primary', 'evt-secret', 'A secret meeting', now(), now(), '{"attendees":[{"email":"met-a@example.test","displayName":"Met A"}]}')`,
    [a.id, accountId],
  );
  const met = await A.rpc("contacts", { search: "met-a" });
  ok((met.data as { email: string; sources: string[] }[] | null)?.some((c) => c.email === "met-a@example.test" && c.sources.includes("meeting")), `A contacts: people met on events ${JSON.stringify(met.data ?? met.error)}`);
  const notMet = await B.rpc("contacts", { search: "met-a" });
  ok(!(notMet.data as { email: string }[] | null)?.some((c) => c.email === "met-a@example.test"), "B contacts: not A's meetings");

  // Names come back as written; only the matching ignores case.
  type Contact = { email: string; display_name: string };
  const metName = (met.data as Contact[] | null)?.find((c) => c.email === "met-a@example.test")?.display_name;
  ok(metName === "Met A", `contacts: a name met on an event keeps its case (${metName})`);
  await db.query(
    `INSERT INTO contacts_directory (user_id, account_id, source, email, display_name)
     VALUES ($1, $2, 'google', 'Ana.Ruiz@example.test', 'Ana Ruiz')`,
    [a.id, accountId],
  );
  const attendees = (name: string) => JSON.stringify({ attendees: [{ email: "ana.ruiz@example.test", displayName: name }, { email: "bo.lee@example.test", displayName: name === "ana ruiz" ? "bo lee" : "Bo Lee" }] });
  for (const [i, name] of ["ana ruiz", "ANA RUIZ", "Ana Ruiz"].entries()) {
    await db.query(
      `INSERT INTO external_events (user_id, account_id, calendar_id, provider_event_id, title, start_at, end_at, raw)
       VALUES ($1, $2, 'primary', $3, 'Lunch', now(), now(), $4)`,
      [a.id, accountId, `evt-case-${i}`, attendees(name)],
    );
  }
  for (const search of ["ana ruiz", "ANA", "Ruiz"]) {
    const res = await A.rpc("contacts", { search });
    const ana = (res.data as Contact[] | null)?.find((c) => c.email === "ana.ruiz@example.test");
    ok(ana?.display_name === "Ana Ruiz", `contacts "${search}": the address book's spelling, case-insensitive match (${JSON.stringify(res.data ?? res.error)})`);
  }
  const bo = await A.rpc("contacts", { search: "BO LEE" });
  const boName = (bo.data as Contact[] | null)?.find((c) => c.email === "bo.lee@example.test")?.display_name;
  ok(boName === "Bo Lee", `contacts: met only on events → the most frequent original spelling (${boName})`);
}

// --- writes keep Supabase's rules -------------------------------------------
{
  const deeper = await A.from("tasks").insert({ title: "step of a step", parent_task_id: stepId });
  ok(deeper.error?.code === "23514", `steps are one level deep (${deeper.error?.code})`);
  const unfiltered = await A.from("labels").update({ name: "all" });
  ok(unfiltered.error?.code === "PGRST100", `unfiltered update refused (${unfiltered.error?.code})`);

  // The outbox's update: per-field LWW.
  const newer = await A.rpc("apply_patch", {
    p_table: "tasks", p_match: { id: taskId }, p_patch: { title: "Brief v2" }, p_field_ts: { title: "2026-10-29T15:30:00.000Z" },
  });
  ok((newer.data as { applied?: string[] } | null)?.applied?.includes("title"), `apply_patch newer → applied: ${JSON.stringify(newer.data ?? newer.error)}`);
  const older = await A.rpc("apply_patch", {
    p_table: "tasks", p_match: { id: taskId }, p_patch: { title: "stale" }, p_field_ts: { title: "2026-10-29T15:10:00.000Z" },
  });
  ok((older.data as { rejected?: string[] } | null)?.rejected?.includes("title"), "apply_patch older → rejected");
  const after = await A.from("tasks").select("title, updated_at, created_at").eq("id", taskId).single();
  ok(after.data?.title === "Brief v2", `LWW kept the newer title: ${after.data?.title}`);

  // `""` in a uuid column means "none" — a domain-less project's domainId.
  // It used to be a 22P02 → 400 that parked the write.
  const blankInsertId = crypto.randomUUID();
  const blankInsert = await A.from("tasks").upsert({ id: blankInsertId, title: "filed", status: "inbox", domain_id: "" }, { onConflict: "id", ignoreDuplicates: true });
  ok(!blankInsert.error, `insert with domain_id "" → null: ${blankInsert.error?.message}`);
  const blankPatch = await A.rpc("apply_patch", {
    p_table: "tasks", p_match: { id: taskId }, p_patch: { domain_id: "" }, p_field_ts: { domain_id: "2026-10-29T15:40:00.000Z" },
  });
  ok(!blankPatch.error, `apply_patch domain_id "" → null: ${blankPatch.error?.message}`);
  const blanked = await A.from("tasks").select("domain_id").eq("id", taskId).single();
  ok(blanked.data?.domain_id === null, `domain_id stored as null: ${blanked.data?.domain_id}`);
  await A.from("tasks").delete().eq("id", blankInsertId);

  // A natural-key upsert, as useVertical ensures the week's sprint.
  const sprint = await A.from("sprints").upsert({ user_id: a.id, week_start: "2026-10-26" }, { onConflict: "user_id,week_start" }).select("*").single();
  ok(sprint.data?.week_start === "2026-10-26", `sprint upsert on (user_id, week_start): ${sprint.error?.message}`);
  const sprintAgain = await A.from("sprints").upsert({ user_id: a.id, week_start: "2026-10-26" }, { onConflict: "user_id,week_start" }).select("*").single();
  ok(sprintAgain.data?.id === sprint.data?.id, "sprint upsert is idempotent");
  const sprintB = await B.from("sprints").upsert({ user_id: b.id, week_start: "2026-10-26" }, { onConflict: "user_id,week_start" }).select("*").single();
  ok(sprintB.data && sprintB.data.id !== sprint.data?.id, "B's sprint for the same week is B's own");

  // Merge-upsert on a field_ts table is per-field last-write-wins (apply_patch's
  // rule), not "every column from EXCLUDED, client stamps win".
  const lwwId = crypto.randomUUID();
  const lwwFirst = await A.from("tasks").upsert(
    { id: lwwId, title: "newer title", notes: "first notes", status: "inbox", field_ts: { title: "2026-10-29T12:00:00.000Z", notes: "2026-10-29T09:00:00.000Z" } },
    { onConflict: "id" },
  );
  ok(!lwwFirst.error, `merge-upsert insert: ${lwwFirst.error?.message}`);
  const lwwStale = await A.from("tasks").upsert(
    { id: lwwId, title: "stale title", notes: "later notes", status: "inbox", field_ts: { title: "2026-10-29T10:00:00.000Z", notes: "2026-10-29T11:00:00.000Z" } },
    { onConflict: "id" },
  );
  ok(!lwwStale.error, `merge-upsert conflict: ${lwwStale.error?.message}`);
  const lwwRow = await A.from("tasks").select("title, notes, field_ts").eq("id", lwwId).single();
  const lwwTs = lwwRow.data?.field_ts as Record<string, string> | undefined;
  ok(lwwRow.data?.title === "newer title", `merge-upsert: an older stamp does not overwrite a newer field (got ${lwwRow.data?.title})`);
  ok(lwwTs?.title === "2026-10-29T12:00:00.000Z", `merge-upsert: the newer stamp is kept (got ${lwwTs?.title})`);
  ok(lwwRow.data?.notes === "later notes" && lwwTs?.notes === "2026-10-29T11:00:00.000Z", "merge-upsert: a newer stamp on another field still applies");
  const lwwFuture = await A.from("tasks").upsert(
    { id: lwwId, title: "from the future", status: "inbox", field_ts: { title: "2999-01-01T00:00:00.000Z" } },
    { onConflict: "id" },
  );
  ok(!lwwFuture.error, `merge-upsert future stamp: ${lwwFuture.error?.message}`);
  const lwwFutureRow = await A.from("tasks").select("title, field_ts").eq("id", lwwId).single();
  const futureTs = (lwwFutureRow.data?.field_ts as Record<string, string> | undefined)?.title ?? "";
  ok(lwwFutureRow.data?.title === "from the future" && futureTs < "2100", `merge-upsert: a future stamp is clamped to now (got ${futureTs})`);
  await A.from("tasks").delete().eq("id", lwwId);

  // inbound_token only moves through rotate_inbound_token.
  await A.from("user_settings").update({ inbound_token: "forged" }).eq("user_id", a.id);
  const settings = await A.from("user_settings").select("*").maybeSingle();
  ok(settings.data?.inbound_token !== "forged", "inbound_token is not client-writable");
  const rotated = await A.rpc("rotate_inbound_token");
  ok(typeof rotated.data === "string" && rotated.data.length === 12, `rotate_inbound_token: 12 chars (${rotated.data})`);

  const first = await A.rpc("claim_reminder", { p_key: "task:x:start:10", p_fire_at: "2026-10-29T16:00:00.400Z", p_channel: "foreground" });
  const second = await A.rpc("claim_reminder", { p_key: "task:x:start:10", p_fire_at: "2026-10-29T16:00:00Z", p_channel: "push" });
  const other = await B.rpc("claim_reminder", { p_key: "task:x:start:10", p_fire_at: "2026-10-29T16:00:00Z" });
  ok(first.data === true && second.data === false, `claim_reminder: first wins once (${first.data}, ${second.data})`);
  ok(other.data === true, "claim_reminder: per account");

  const contacts = await A.rpc("contacts", { search: "" });
  ok(!contacts.error && Array.isArray(contacts.data), `contacts: ${contacts.error?.message}`);

  const hidden = await A.from("calendar_accounts").select("refresh_token_enc");
  ok(hidden.error != null, "calendar_accounts token columns are not readable");
  const cleanup = await A.from("tasks").delete().eq("id", stepId);
  ok(!cleanup.error, "A delete own step");
  const gone = await A.from("tasks").select("id").eq("id", stepId);
  ok((gone.data ?? []).length === 0, "deleted");
}

// --- response shapes, and grammar we don't speak fails closed ----------------
{
  const all = await A.from("tasks").select("id", { count: "exact" }).range(0, 0);
  ok(all.data?.length === 1 && typeof all.count === "number" && all.count >= 1, `count=exact → Content-Range total (${all.count})`);
  const head = await A.from("tasks").select("id", { count: "exact", head: true });
  ok(head.data === null && head.count === all.count, "head + count: no body, same total");
  const mine = await B.from("tasks").select("id", { count: "exact", head: true }).eq("id", taskId);
  ok(mine.count === 0, "count is owner-scoped too");

  const rep = await A.from("labels").insert({ name: "rep" }).select("id, name");
  ok(Array.isArray(rep.data) && rep.data[0]?.name === "rep", "return=representation → the rows written");
  const minimal = await A.from("labels").update({ name: "rep2" }).eq("name", "rep");
  ok(!minimal.error && minimal.status === 204 && minimal.data === null, `return=minimal → 204 (${minimal.status})`);

  const raw = async (path: string, headers: Record<string, string>) =>
    (await call(path, { headers: { Authorization: `Bearer ${a.token}`, ...headers } })).json() as Promise<{ code?: string }>;
  const refusals: [string, string, Record<string, string>, string][] = [
    ["unknown operator", "/api/rest/v1/tasks?title=cs.%7Bx%7D", {}, "PGRST100"],
    ["unknown Prefer", "/api/rest/v1/tasks?select=id", { Prefer: "handling=strict" }, "PGRST122"],
    ["missing=default", "/api/rest/v1/tasks?select=id", { Prefer: "missing=default" }, "PGRST122"],
    ["csv Accept", "/api/rest/v1/tasks?select=id", { Accept: "text/csv" }, "PGRST107"],
    ["nulls=stripped", "/api/rest/v1/tasks?select=id", { Accept: "application/vnd.pgrst.array+json;nulls=stripped" }, "PGRST107"],
    ["Range header", "/api/rest/v1/tasks?select=id", { Range: "0-9" }, "PGRST100"],
    ["embed hint", "/api/rest/v1/tasks?select=id,task_labels!inner(label_id)", {}, "PGRST100"],
    ["alias", "/api/rest/v1/tasks?select=t:title", {}, "PGRST100"],
    ["cast", "/api/rest/v1/tasks?select=title::text", {}, "PGRST100"],
    ["embedded filter", "/api/rest/v1/tasks?select=*,task_labels(label_id)&task_labels.label_id=eq.x", {}, "PGRST100"],
    ["unknown embed", "/api/rest/v1/tasks?select=*,projects(name)", {}, "PGRST200"],
    ["on_conflict on GET", "/api/rest/v1/tasks?select=id&on_conflict=id", {}, "PGRST100"],
  ];
  for (const [label, path, headers, code] of refusals) {
    const body = await raw(path, headers);
    ok(body.code === code, `fails closed — ${label}: ${body.code}`);
  }
  const extraArg = await A.rpc("contacts", { search: "", user_id: b.id });
  ok(extraArg.error?.code === "PGRST202", `rpc with an argument it does not take: PGRST202 (${extraArg.error?.code})`);
}

// --- jsonb double-encode: string-scalar rows heal on read, writes store arrays ---
{
  const acct = crypto.randomUUID();
  await db.query(
    `INSERT INTO calendar_accounts (id, user_id, provider, email, sync_direction, calendars)
     VALUES ($1, $2, 'icloud', 'jsonb-heal@example.test', 'two_way', to_jsonb('[{"id":"a"}]'::text))`,
    [acct, a.id],
  );
  const typeBefore = await db.query<{ t: string }>(`SELECT jsonb_typeof(calendars) AS t FROM calendar_accounts WHERE id = $1`, [acct]);
  ok(typeBefore.rows[0]?.t === "string", `fixture is a jsonb string scalar (${typeBefore.rows[0]?.t})`);
  const read = await A.from("calendar_accounts").select("id, calendars").eq("id", acct).single();
  const cals = read.data?.calendars as unknown;
  ok(Array.isArray(cals) && cals.length === 1 && (cals[0] as { id?: string }).id === "a", `REST heals string-scalar calendars: ${JSON.stringify(cals ?? read.error)}`);

  const evt = crypto.randomUUID();
  await db.query(
    `INSERT INTO external_events (id, user_id, account_id, calendar_id, provider_event_id, title, start_at, end_at, raw)
     VALUES ($1, $2, $3, 'a', 'heal-raw', 'heal raw', now(), now(), to_jsonb('{"caldav_href":"/x.ics"}'::text))`,
    [evt, a.id, acct],
  );
  const rawRead = await A.from("external_events").select("id, raw").eq("id", evt).single();
  ok((rawRead.data?.raw as { caldav_href?: string } | null)?.caldav_href === "/x.ics", `REST heals string-scalar raw: ${JSON.stringify(rawRead.data ?? rawRead.error)}`);

  await updateAccount(sql, acct, a.id, { calendars: [{ id: "a" }, { id: "b" }] });
  const typeAfter = await db.query<{ t: string; n: number }>(
    `SELECT jsonb_typeof(calendars) AS t, jsonb_array_length(calendars) AS n FROM calendar_accounts WHERE id = $1`,
    [acct],
  );
  ok(typeAfter.rows[0]?.t === "array" && typeAfter.rows[0]?.n === 2, `updateAccount stores a jsonb array (${JSON.stringify(typeAfter.rows[0])})`);
}

// --- freeze ------------------------------------------------------------------
frozen = true;
{
  const read = await A.from("tasks").select("id").eq("id", taskId);
  ok(!read.error && read.data?.length === 1, "frozen: reads still work");
  const write = await A.from("labels").insert({ name: "during freeze" });
  ok(write.error && write.status === 503, `frozen: writes 503 (${write.status})`);
  const contacts = await A.rpc("contacts", { search: "" });
  ok(!contacts.error, "frozen: contacts still answers");
}
frozen = false;

// --- CORS preflight for the builder's headers --------------------------------
{
  const pre = await call("/api/rest/v1/tasks", {
    method: "OPTIONS",
    headers: {
      "Access-Control-Request-Method": "PATCH",
      "Access-Control-Request-Headers": "authorization, apikey, content-type, prefer, content-profile, x-client-info",
    },
  });
  const allow = pre.headers.get("access-control-allow-headers") ?? "";
  ok(pre.status === 204 && ["prefer", "content-profile", "accept-profile", "authorization"].every((h) => allow.includes(h)), "preflight allows the builder's headers");
}

// --- Hyperdrive: cacheable until this user writes; write-then-read is fresh --
{
  resetWriteFreshnessForTests();
  const created = await A.from("tasks").insert({ title: "hyperdrive-raw" }).select("id,title").single();
  ok(!created.error && created.data?.id, `hyperdrive: insert a row (${created.error?.message ?? "ok"})`);
  const hyperId = created.data!.id as string;
  // The insert stamped a write epoch. Drop it so the next GET is the cacheable shape.
  resetWriteFreshnessForTests();

  const hyperCache = new Map<string, unknown>();
  const lastBodySql = () =>
    [...sent].reverse().find((t) => /json_agg\(_r\)/.test(t) && !/\b(INSERT|UPDATE|DELETE)\b/i.test(t)) ?? "";
  Object.assign(sql, {
    unsafe: (text: string, params?: unknown[]) => {
      sent.push(text);
      const mutating = /\b(INSERT|UPDATE|DELETE)\b/i.test(text);
      const volatile = /\bnow\s*\(/i.test(text);
      const key = !mutating && !volatile ? `${text}\0${JSON.stringify(params ?? [])}` : null;
      if (key && hyperCache.has(key)) return Promise.resolve(hyperCache.get(key));
      const result = rawUnsafe(text, params);
      if (key) {
        return Promise.resolve(result).then((rows) => {
          hyperCache.set(key, rows);
          return rows;
        });
      }
      return result;
    },
  });

  const first = await A.from("tasks").select("id,title").eq("id", hyperId);
  ok(first.data?.[0]?.title === "hyperdrive-raw", "hyperdrive: cacheable GET sees the row");
  ok(!/\bnow\s*\(/i.test(lastBodySql()), `cacheable GET omits now() so Hyperdrive can cache it`);

  // A write that bypasses REST (what Hyperdrive itself does not invalidate).
  await db.query(`UPDATE tasks SET title = 'stale-if-cached' WHERE id = $1`, [hyperId]);
  const stale = await A.from("tasks").select("id,title").eq("id", hyperId);
  ok(
    stale.data?.[0]?.title === "hyperdrive-raw",
    `HYPERDRIVE path serves the cached pre-write list (${stale.data?.[0]?.title})`,
  );

  const patched = await A.from("tasks").update({ title: "hyperdrive-fresh" }).eq("id", hyperId);
  ok(!patched.error, `hyperdrive: PATCH ${patched.error?.message ?? "ok"}`);
  const fresh = await A.from("tasks").select("id,title").eq("id", hyperId);
  ok(
    fresh.data?.[0]?.title === "hyperdrive-fresh",
    `write-then-read through the HYPERDRIVE path returns the new row (got ${String(fresh.data?.[0]?.title)})`,
  );
  ok(
    lastBodySql().includes(HYPERDRIVE_BYPASS),
    "post-write GET appends now() IS NOT NULL so Hyperdrive will not cache it",
  );

  const bBefore = sent.length;
  await B.from("tasks").select("id").limit(1);
  const bSql = sent.slice(bBefore).find((t) => /json_agg\(_r\)/.test(t) && !/\b(INSERT|UPDATE|DELETE)\b/i.test(t)) ?? "";
  ok(!/\bnow\s*\(/i.test(bSql), "another user's GET stays cacheable after A's write");

  Object.assign(sql, {
    unsafe: (text: string, params?: unknown[]) => {
      sent.push(text);
      return rawUnsafe(text, params);
    },
  });
  resetWriteFreshnessForTests();
  const aged = await A.from("tasks").select("id,title").eq("id", hyperId);
  const agedSql = lastBodySql();
  ok(aged.data?.[0]?.title === "hyperdrive-fresh", "committed title survives once the bypass drops");
  ok(!/\bnow\s*\(/i.test(agedSql), "GET with no recent write is cacheable again");
}

// --- transfer: full vs quiet-delta vs one-change, then extrapolate ----------
{
  const EVENT_N = 400;
  const ROUTE_N = 200;
  const TASK_N = 80;
  const PROD = { events: 11_951, routing: 2_715, tasks: 783 };
  const EVENT_SELECT =
    "id,account_id,provider_event_id,calendar_id,title,start_at,end_at,all_day,location,busy,self_rsvp,recurring_event_id,last_synced_at";
  const acct = await db.query<{ id: string }>(
    `INSERT INTO calendar_accounts (user_id, provider, email, sync_direction)
     VALUES ($1, 'google', 'xfer-cal@example.test', 'read_only') RETURNING id`,
    [a.id],
  );
  const accountId = acct.rows[0].id;
  await db.query(
    `INSERT INTO external_events (user_id, account_id, calendar_id, provider_event_id, title, start_at, end_at, location, busy, self_rsvp)
     SELECT $1, $2, 'primary', 'xfer-' || g, 'Weekly sync ' || g,
            TIMESTAMPTZ '2026-09-01 09:00:00+00' + (g || ' hours')::interval,
            TIMESTAMPTZ '2026-09-01 09:30:00+00' + (g || ' hours')::interval,
            'Zoom', true, 'accepted'
       FROM generate_series(1, $3) g`,
    [a.id, accountId, EVENT_N],
  );
  const sprintId = crypto.randomUUID();
  await db.query(`INSERT INTO sprints (id, user_id, week_start) VALUES ($1, $2, '2026-11-16')`, [sprintId, a.id]);
  await db.query(
    `INSERT INTO tasks (user_id, title, status, sprint_id, notes)
     SELECT $1, 'Sprint work ' || g, 'planned', $2, 'notes for a lived-in task that is not tiny'
       FROM generate_series(1, $3) g`,
    [a.id, sprintId, TASK_N],
  );
  await db.query(
    `INSERT INTO event_domain_routing (user_id, event_key, domain_id, routed_at)
     SELECT $1, 'acct:xfer-' || g, $2, TIMESTAMPTZ '2026-09-01 00:00:00+00'
       FROM generate_series(1, $3) g`,
    [a.id, domainId, ROUTE_N],
  );

  const range = `start_at=lt.2026-12-01T00:00:00.000Z&end_at=gt.2026-08-01T00:00:00.000Z`;
  const since = encodeURIComponent("2020-01-01T00:00:00.000Z");
  const future = encodeURIComponent("2099-01-01T00:00:00.000Z");
  const auth = { Authorization: `Bearer ${a.token}` };

  async function bytesOf(path: string, prefer?: string): Promise<number> {
    const res = await call(path, { headers: prefer ? { ...auth, Prefer: prefer } : auth });
    const text = await res.text();
    ok(res.ok, `transfer GET ${path.slice(0, 60)}: ${res.status}`);
    return new TextEncoder().encode(text).length;
  }

  const eventFull = await bytesOf(`/api/rest/v1/external_events?select=${EVENT_SELECT}&${range}&order=start_at.asc,id.asc`);
  const eventQuiet = await bytesOf(
    `/api/rest/v1/external_events?select=${EVENT_SELECT}&${range}&nuvo_since=${future}`,
    "nuvo-delta",
  );
  const eventWarm = await bytesOf(
    `/api/rest/v1/external_events?select=${EVENT_SELECT}&${range}&nuvo_since=${since}`,
    "nuvo-delta",
  );
  const routeFull = await bytesOf(`/api/rest/v1/event_domain_routing?select=event_key,domain_id,manual_domain_id&order=event_key.asc`);
  const routeQuiet = await bytesOf(
    `/api/rest/v1/event_domain_routing?select=event_key,domain_id,manual_domain_id&nuvo_since=${future}`,
    "nuvo-delta",
  );
  const sprintFull = await bytesOf(
    `/api/rest/v1/tasks?select=*,task_labels(label_id)&sprint_id=eq.${sprintId}&status=neq.trashed&parent_task_id=is.null`,
  );
  const sprintQuiet = await bytesOf(
    `/api/rest/v1/tasks?select=*,task_labels(label_id)&sprint_id=eq.${sprintId}&status=neq.trashed&parent_task_id=is.null&nuvo_since=${future}`,
    "nuvo-delta",
  );

  ok(eventQuiet < eventFull, `event quiet delta (${eventQuiet}) < full (${eventFull})`);
  ok(eventWarm > eventQuiet, `event warm delta (${eventWarm}) carries rows`);
  ok(routeQuiet < routeFull, `routing quiet delta (${routeQuiet}) < full (${routeFull})`);
  ok(sprintQuiet < sprintFull, `sprint quiet delta (${sprintQuiet}) < full (${sprintFull})`);

  const scale = (sample: number, n: number, prod: number) => Math.round((sample / n) * prod);
  const report = {
    events: {
      sample: EVENT_N,
      full: eventFull,
      quietDelta: eventQuiet,
      warmDelta: eventWarm,
      prodFull: scale(eventFull, EVENT_N, PROD.events),
      prodQuiet: scale(eventQuiet, EVENT_N, PROD.events),
    },
    routing: {
      sample: ROUTE_N,
      full: routeFull,
      quietDelta: routeQuiet,
      prodFull: scale(routeFull, ROUTE_N, PROD.routing),
      prodQuiet: scale(routeQuiet, ROUTE_N, PROD.routing),
    },
    sprint: {
      sample: TASK_N,
      full: sprintFull,
      quietDelta: sprintQuiet,
      prodFull: scale(sprintFull, TASK_N, PROD.tasks),
      prodQuiet: scale(sprintQuiet, TASK_N, PROD.tasks),
    },
  };
  console.log("NUVO_TRANSFER_BYTES " + JSON.stringify(report));
}

restoreIo();
await kysely.destroy();
await db.close();

console.log(`${checks} checks, ${fails.length} failed`);
if (fails.length) {
  for (const f of fails) console.error("  FAIL", f);
  process.exit(1);
}
console.log("rest (PostgREST subset): ok");
