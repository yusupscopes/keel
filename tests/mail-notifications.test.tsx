import { beforeEach, describe, expect, it, vi } from "vitest";
import { inserted } from "./setup-mocks";
import { mail, renderMail, type MailMessage } from "@/kit/mail";
import { defineNotification, notify } from "@/kit/notifications";
import WelcomeEmail from "@/emails/welcome";

vi.mock("@/notifications", () => ({}));

const sent: MailMessage[] = [];
beforeEach(() => {
  sent.length = 0;
  inserted.length = 0;
  mail.use({ send: async (m) => (sent.push(m), {}) });
});

describe("mail", () => {
  it("renders React Email to html and text", async () => {
    const m = await renderMail({ to: "a@b.c", subject: "Hi", react: <WelcomeEmail name="Ana" url="http://x" /> });
    expect(m.html).toContain("Welcome, Ana!");
    expect(m.text?.toLowerCase()).toContain("welcome, ana!");
  });

  it("sends through the active driver with a default from", async () => {
    await mail.send({ to: "a@b.c", subject: "Hi", text: "yo" });
    expect(sent[0]).toMatchObject({ to: "a@b.c", subject: "Hi", from: expect.any(String) });
  });
});

describe("notifications", () => {
  const user = { id: "u1", email: "u1@example.com", name: "Uma" };

  it("delivers to database and mail channels", async () => {
    const n = defineNotification<{ amount: number }>({
      type: "test-paid",
      via: ["database", "mail"],
      toDatabase: (_u, d) => ({ title: "Paid", body: `$${d.amount}`, actionUrl: "/billing" }),
    });
    await notify(user, n, { amount: 5 });
    expect(inserted[0].values).toMatchObject({ userId: "u1", type: "test-paid", title: "Paid", body: "$5" });
    expect(sent[0]).toMatchObject({ to: "u1@example.com", subject: "Paid" });
    expect(sent[0].html).toContain("$5");
  });

  it("supports dynamic channels", async () => {
    const n = defineNotification<{ urgent: boolean }>({
      type: "test-dynamic",
      via: (_u, d) => (d.urgent ? ["mail", "database"] : ["database"]),
      toDatabase: () => ({ title: "Hey" }),
    });
    await notify(user, n, { urgent: false });
    expect(sent).toHaveLength(0);
    expect(inserted).toHaveLength(1);
  });
});
