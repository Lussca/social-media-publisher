import { expect, test } from "vitest";
import { daySummary, monthInfo, pendingQueue, schedulerStopped, validDay } from "@/lib/calendar";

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
test("fila traz só o que falta, do mais antigo ao mais novo", () => {
  const post = (id: string, scheduledAt: string, status: string) => ({ id, title: id, scheduledAt, targets: [{ status, network: "youtube" }] }) as never;
  const q = pendingQueue([post("c", "2027-01-09T00:00:00Z", "draft"), post("x", "2027-01-01T00:00:00Z", "published"), post("s", "2027-01-02T00:00:00Z", "scheduled"), post("a", "2027-01-03T00:00:00Z", "todo")], new Date("2027-01-01T00:00:00Z"));
  expect(q.map((p) => p.id)).toEqual(["a", "c"]);
});
test("dia pré-escolhido só vale se existir", () => {
  expect(validDay("2027-02-28")).toBe("2027-02-28");
  for (const d of ["2027-02-30", "2027-13-01", "amanhã", undefined]) expect(validDay(d)).toBe("");
});

test("erro e conferência entram na fila e no resumo", () => {
  const p = (status: string) => ({ id: status, title: "t", scheduledAt: "2027-01-05T00:00:00Z", targets: [{ status, network: "instagram" }, { status: "published", network: "tiktok" }] }) as never;
  expect(pendingQueue([p("failed"), p("needs_check"), p("processing")], new Date("2027-01-04T00:00:00Z")).map((x) => x.id)).toEqual(["failed", "needs_check"]);
  expect(daySummary(p("failed"), new Date("2027-01-04T00:00:00Z"))).toEqual({ text: "Resolver: Instagram", cls: "st-late", late: true });
});

test("Reel que passou 5 min do horário sem sair aparece como atrasado", () => {
  const p = { id: "r", title: "t", scheduledAt: "2027-01-04T12:00:00Z", targets: [{ status: "scheduled", network: "instagram" }] } as never;
  expect(pendingQueue([p], new Date("2027-01-04T12:04:00Z"))).toHaveLength(0);
  expect(pendingQueue([p], new Date("2027-01-04T12:06:00Z"))).toHaveLength(1);
  expect(daySummary(p, new Date("2027-01-04T12:06:00Z")).text).toBe("Atrasado: Instagram");
});
test("aviso quando o agendador para", () => {
  const n = new Date("2027-01-04T12:00:00Z");
  expect(schedulerStopped(null, n)).toBe(true);
  expect(schedulerStopped("2027-01-04T11:50:00Z", n)).toBe(true);
  expect(schedulerStopped("2027-01-04T11:58:00Z", n)).toBe(false);
});
