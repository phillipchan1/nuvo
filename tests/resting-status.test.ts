import { describe, expect, it } from "vitest";
import { restingTaskStatus } from "../supabase/functions/_shared/planningRules";
import { restingStatus } from "../src/lib/types";

// D-260 — a task with only a domain and no date showed in no list, so clearing a
// date (or capturing "call X #sce") made work vanish. A domain tag is not a home.
describe("where an undated task rests (D-260)", () => {
  const none = { do_date: null, project_id: null, initiative_id: null, sprint_id: null };

  it("a dated task is planned", () => {
    expect(restingTaskStatus({ ...none, do_date: "2026-11-30" })).toBe("planned");
  });

  it("a project, an initiative or the week is a home → backlog", () => {
    expect(restingTaskStatus({ ...none, project_id: "p" })).toBe("backlog");
    expect(restingTaskStatus({ ...none, initiative_id: "i" })).toBe("backlog");
    expect(restingTaskStatus({ ...none, sprint_id: "s" })).toBe("backlog");
  });

  it("a domain tag alone is NOT a home → inbox", () => {
    const domainOnly = { ...none, domain_id: "sce" };
    expect(restingTaskStatus(domainOnly)).toBe("inbox");
    expect(restingStatus(domainOnly)).toBe("inbox");
  });
});
