const TZ = "America/Sao_Paulo";
const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});

export function utcToLocal(iso: string): { date: string; time: string } {
  const p = Object.fromEntries(parts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** Lança RangeError se a data não existir. */
export function localToUtc(date: string, time: string): string {
  const wall = Date.parse(`${date}T${time}:00.000Z`);
  const l = utcToLocal(new Date(wall).toISOString());
  const offset = Date.parse(`${l.date}T${l.time}:00.000Z`) - wall;
  return new Date(wall - offset).toISOString();
}

export const formatDay = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, weekday: "short", day: "2-digit", month: "2-digit" }).format(new Date(iso)).replace(".", "");
