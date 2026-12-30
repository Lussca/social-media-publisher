import { expect, test } from "vitest";
import { daySummary, monthInfo } from "@/lib/calendar";

test("mês usa o dia de São Paulo, não o de UTC", () =>
  expect(monthInfo(undefined, new Date("2027-02-01T01:00:00Z"))).toMatchObject({ ym: "2027-01", today: "2027-01-31" }));
test("virada de ano e limites do mês", () => {
  const m = monthInfo("2026-12", new Date("2027-01-04T12:00:00Z"));
  expect(m).toMatchObject({ prev: "2026-11", next: "2027-01", from: "2026-12-01T03:00:00.000Z", to: "2027-01-01T03:00:00.000Z", name: "Dezembro de 2026" });
  expect(m.days.filter(Boolean)).toHaveLength(31);
  expect(m.days.indexOf("2026-12-01")).toBe(2);
});
test("mês inválido cai no atual", () => expect(monthInfo("2027-13", new Date("2027-01-04T12:00:00Z")).ym).toBe("2027-01"));
test("resumo do dia distingue rascunho, pendente, atrasado e publicado", () => {
  const now = new Date("2027-01-04T12:00:00Z");
  const post = (scheduledAt: string, ...s: string[]) =>
    ({ id: "p", title: "t", scheduledAt, targets: s.map((status, i) => ({ status, network: ["youtube", "tiktok"][i] })) }) as never;
  const later = "2027-01-05T12:00:00Z", before = "2027-01-03T12:00:00Z";
  expect(daySummary(post(later, "draft", "draft"), now)).toEqual({ text: "Rascunho", cls: "muted", late: false });
  expect(daySummary(post(later, "published", "todo"), now)).toEqual({ text: "Falta: TikTok", cls: "muted", late: false });
  expect(daySummary(post(before, "todo", "published"), now)).toEqual({ text: "Atrasado: YouTube", cls: "st-late", late: true });
  expect(daySummary(post(before, "published", "published"), now)).toEqual({ text: "Tudo publicado", cls: "st-published", late: false });
});
