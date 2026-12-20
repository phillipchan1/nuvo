// Worker MCP calendar tools must not stay on Supabase after cutover.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const workerSrc = join(here, "../worker/src");

function src(name: string) {
  return readFileSync(join(workerSrc, name), "utf8");
}

describe("no active stay_on_supabase gates on MCP / calendar writes", () => {
  it("agentExec, agentCalendars, and mcpHttp never return stay_on_supabase", () => {
    expect(src("agentExec.ts")).not.toMatch(/stay_on_supabase/);
    expect(src("agentCalendars.ts")).not.toMatch(/stay_on_supabase/);
    expect(src("mcpHttp.ts")).not.toMatch(/stay_on_supabase/);
    expect(src("agentExec.ts")).not.toMatch(/calendar provider writes stay on Supabase/);
  });

  it("userdata catch-all no longer lists ported apple-identity / delete-account", () => {
    const blocked = src("blocked.ts");
    expect(blocked).toMatch(/BLOCKED_USERDATA_FUNCTIONS = new Set<string>\(\[\]\)/);
    expect(blocked).not.toMatch(/"apple-identity"/);
    expect(blocked).not.toMatch(/"delete-account"/);
  });
});
