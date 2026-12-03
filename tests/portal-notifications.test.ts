// The expert portal's notification panel and Home's important-task indicator (3 Dec 2026): events
// worked out from the expert's own records, the unread count and marking them seen, and tasks
// ordered and flagged by how soon they are due.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { PGlite } from "@electric-sql/pglite";
import { openTestDb } from "./fixtures/db";
import type { DB } from "@/db/client";
import { applications, expertDocuments, experts, payouts } from "@/db/schema";
import { dueInfo, portalFrame, sortTasks, type HomeTask } from "@/lib/server/portal-home";
import { applicationEvent, markNotificationsSeen, portalNotifications } from "@/lib/server/portal-notifications";

let db: DB;
let client: PGlite;

beforeAll(async () => {
  ({ db, client } = await openTestDb({ demo: true }));
});
afterAll(async () => {
  await client.close();
});

describe("due dates and task order", () => {
  it("words the due date and flags overdue, today and the next three days", () => {
    expect(dueInfo(null)).toBeNull();
    expect(dueInfo("2026-12-01", "2026-12-03")).toMatchObject({ text: "Overdue by 2 days", level: "overdue", urgent: true });
    expect(dueInfo("2026-12-03", "2026-12-03")).toMatchObject({ text: "Due today", urgent: true });
    expect(dueInfo("2026-12-04", "2026-12-03")).toMatchObject({ text: "Due in 1 day", level: "soon", urgent: true });
    expect(dueInfo("2026-12-10", "2026-12-03")).toMatchObject({ level: "later", urgent: false });
  });

  it("puts urgent tasks first, then dated ones, then the rest in their order", () => {
    const t = (key: string, due: string | null): HomeTask => ({ key, due, title: key, body: "", href: "/me", cta: "Go" });
    const sorted = sortTasks([t("profile", null), t("later", "2026-12-20"), t("checkin", null), t("overdue", "2026-12-01"), t("soon", "2026-12-04")], "2026-12-03");
    expect(sorted.map((x) => x.key)).toEqual(["overdue", "soon", "later", "profile", "checkin"]);
  });
});

describe("notifications", () => {
  it("ignores a stage set when they applied and words each later step", () => {
    const at = new Date("2026-12-01T10:00:00Z");
    const a = { id: "a1", title: "Rust reviewer", stage: "new", status: "new", statusLabel: "Received", createdAt: at, stageChangedAt: at };
    expect(applicationEvent(a)).toBeNull();
    const later = new Date("2026-12-02T10:00:00Z");
    expect(applicationEvent({ ...a, stage: "selected", stageChangedAt: later })).toMatchObject({ kind: "offer", title: "You've been selected: Rust reviewer", href: "/me/offers/a1" });
    expect(applicationEvent({ ...a, stage: "active", stageChangedAt: later })).toMatchObject({ title: "Work has started: Rust reviewer" });
    expect(applicationEvent({ ...a, stage: "shortlisted", statusLabel: "Shortlisted", stageChangedAt: later })).toMatchObject({ kind: "application", body: "Shortlisted", href: "/me/applications/a1" });
    expect(applicationEvent({ ...a, status: "withdrawn", stage: "rejected", stageChangedAt: later })).toBeNull();
  });

  it("lists offers, documents and payments from their records, counts unread, and marks them seen", async () => {
    const [riya] = await db.select().from(experts).where(eq(experts.email, "demo.expert@example.com"));
    const now = new Date();
    await db.update(experts).set({ portalJoinedAt: new Date(now.getTime() - 30 * 86_400_000) }).where(eq(experts.id, riya.id));
    await db.update(applications).set({ stage: "selected", stageChangedAt: new Date(now.getTime() - 3600_000) }).where(eq(applications.expertId, riya.id));
    await db.insert(expertDocuments).values({ expertId: riya.id, title: "Statement of work", status: "sent", sentAt: new Date(now.getTime() - 7200_000) });
    const today = now.toISOString().slice(0, 10);
    await db.insert(payouts).values({ expertId: riya.id, amount: 5000, currency: "INR", status: "paid", paidOn: today, label: "November tasks" });

    let n = await portalNotifications(db, riya.id, { now });
    const titles = n.items.map((i) => i.title);
    expect(titles).toEqual(expect.arrayContaining([expect.stringMatching(/^You've been selected: /), "New document to sign: Statement of work", expect.stringMatching(/^Payment sent: /)]));
    expect(n.unread).toBeGreaterThanOrEqual(3);
    // Newest first.
    expect([...n.items].sort((a, b) => b.at.localeCompare(a.at)).map((i) => i.key)).toEqual(n.items.map((i) => i.key));

    await markNotificationsSeen(db, riya.id, new Date(now.getTime() + 1000));
    n = await portalNotifications(db, riya.id, { now });
    expect(n.unread).toBe(0);
    expect(n.items.every((i) => !i.unread)).toBe(true);

    // The frame carries them, and Home's count for the rail (the document to sign is a task).
    const f = await portalFrame(db, riya.id);
    expect(f.notifications.items.length).toBeGreaterThan(0);
    expect(f.attention.home).toBeGreaterThanOrEqual(1);
  });

  it("flags Home as urgent when a task is due within three days", async () => {
    const [riya] = await db.select().from(experts).where(eq(experts.email, "demo.expert@example.com"));
    const soon = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    await db.update(expertDocuments).set({ dueOn: soon }).where(eq(expertDocuments.expertId, riya.id));
    expect((await portalFrame(db, riya.id)).homeUrgent).toBe(true);
  });
});
