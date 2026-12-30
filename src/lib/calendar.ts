import { localToUtc, utcToLocal } from "./posts/time";
import { NETWORK_NAMES, type Post, type Target } from "./posts/types";

const pad = (n: number) => String(n).padStart(2, "0");

export function monthInfo(param: string | undefined, now: Date) {
  const today = utcToLocal(now.toISOString()).date;
  const ym = /^20\d\d-(0[1-9]|1[0-2])$/.test(param ?? "") ? param! : today.slice(0, 7);
  const [y, m] = ym.split("-").map(Number);
  const shift = (d: number) => new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => `${ym}-${pad(i + 1)}`)];
  while (days.length % 7) days.push(null);
  const name = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
  return {
    ym, today, days, prev: shift(-1), next: shift(1), name: name[0].toUpperCase() + name.slice(1),
    from: localToUtc(`${ym}-01`, "00:00"), to: localToUtc(`${shift(1)}-01`, "00:00"),
  };
}

const LABEL = {
  draft: "rascunho", scheduled: "agendado", processing: "publicando", publishing: "publicando",
  todo: "falta publicar", published: "publicado", failed: "erro", needs_check: "conferir",
} as const;

/** O Instagram tem 5 minutos de folga, porque o painel publica em passos. */
export const isLate = (p: Post, t: Target, now: Date) =>
  (t.status === "todo" && Date.parse(p.scheduledAt) < now.getTime()) || (t.status === "scheduled" && Date.parse(p.scheduledAt) + 300_000 < now.getTime());

export const schedulerStopped = (lastTick: string | null, now: Date) => !lastTick || now.getTime() - Date.parse(lastTick) > 300_000;
export const statusLabel = (p: Post, t: Target, now: Date) =>
  isLate(p, t, now) ? { text: "atrasado", cls: "st-late" } : { text: LABEL[t.status], cls: `st-${t.status}` };

/** Só o Lucas resolve: falhou ou precisa de conferência. */
export const needsHelp = (t: Target) => t.status === "failed" || t.status === "needs_check";

export function daySummary(p: Post, now: Date): { text: string; cls: string; late: boolean } {
  const left = p.targets.filter((t) => t.status !== "published");
  if (!left.length) return { text: "Tudo publicado", cls: "st-published", late: false };
  const stuck = left.filter(needsHelp);
  if (stuck.length) return { text: `Resolver: ${stuck.map((t) => NETWORK_NAMES[t.network]).join(", ")}`, cls: "st-late", late: true };
  if (left.some((t) => t.status === "draft")) return { text: "Rascunho", cls: "muted", late: false };
  const late = left.some((t) => isLate(p, t, now));
  return { text: `${late ? "Atrasado" : "Falta"}: ${left.map((t) => NETWORK_NAMES[t.network]).join(", ")}`, cls: late ? "st-late" : "muted", late };
}

/** O que ainda depende do Lucas: resolver um erro, publicar à mão ou terminar o rascunho. */
export const pendingQueue = (posts: Post[], now: Date) =>
  posts.filter((p) => p.targets.some((t) => t.status === "todo" || t.status === "draft" || needsHelp(t) || isLate(p, t, now)))
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

export function validDay(d: string | undefined): string {
  if (!/^20\d\d-\d\d-\d\d$/.test(d ?? "")) return "";
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().startsWith(d!) ? d! : "";
}
