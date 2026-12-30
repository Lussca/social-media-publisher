import { expect, test } from "vitest";
import { localToUtc, utcToLocal } from "@/lib/posts/time";
import { validatePost } from "@/lib/posts/validate";
import { input, now } from "./helpers";

const fieldsOf = (e: { field: string }[]) => e.map((x) => x.field);

test("23:30 em São Paulo vira o dia seguinte em UTC e volta igual", () => {
  expect(localToUtc("2027-01-04", "23:30")).toBe("2027-01-05T02:30:00.000Z");
  expect(utcToLocal("2027-01-05T02:30:00.000Z")).toEqual({ date: "2027-01-04", time: "23:30" });
});
test("meia-noite não vira 24:00", () =>
  expect(utcToLocal("2027-01-05T03:00:00.000Z")).toEqual({ date: "2027-01-05", time: "00:00" }));
test("postagem completa é válida", () => expect(validatePost(input(), now)).toEqual([]));
test("recusa data no passado", () =>
  expect(fieldsOf(validatePost(input({ scheduledAt: "2027-01-04T11:59:00.000Z" }), now))).toContain("scheduledAt"));
test("recusa data inválida", () =>
  expect(fieldsOf(validatePost(input({ scheduledAt: "ontem" }), now))).toContain("scheduledAt"));
test("Instagram exige vídeo", () =>
  expect(fieldsOf(validatePost(input({ videoUrl: undefined, videoType: undefined }), now))).toContain("videoUrl"));
test("YouTube sem vídeo é aceito", () =>
  expect(validatePost(input({ videoUrl: undefined, videoType: undefined, targets: { youtube: { title: "Oi" } } }), now)).toEqual([]));
test("vídeo de fora do armazenamento é recusado", () =>
  expect(fieldsOf(validatePost(input({ videoUrl: "https://exemplo.com/a.mp4" }), now))).toContain("videoUrl"));
test("exige ao menos uma rede", () =>
  expect(fieldsOf(validatePost(input({ targets: {} }), now))).toContain("targets"));
test("exige título no YouTube", () =>
  expect(fieldsOf(validatePost(input({ targets: { youtube: { title: " " } } }), now))).toContain("youtube.title"));
test("título do YouTube com 101 caracteres é recusado", () =>
  expect(fieldsOf(validatePost(input({ targets: { youtube: { title: "a".repeat(101) } } }), now))).toContain("youtube.title"));
test("descrição e tags do YouTube têm limite", () => {
  const f = fieldsOf(validatePost(input({ targets: { youtube: { title: "a", description: "a".repeat(5001), tags: ["a".repeat(501)] } } }), now));
  expect(f).toEqual(expect.arrayContaining(["youtube.description", "youtube.tags"]));
});
test("legenda com 2201 caracteres é recusada", () => {
  const c = { caption: "a".repeat(2201) };
  expect(fieldsOf(validatePost(input({ targets: { instagram: c, tiktok: c } }), now))).toEqual(["instagram.caption", "tiktok.caption"]);
});
test("entrada malformada não quebra", () => {
  expect(validatePost(null as never, now).length).toBeGreaterThan(0);
  expect(validatePost({ targets: { youtube: { tags: "x" } } } as never, now).length).toBeGreaterThan(0);
});

test("mais de 30 hashtags ou 20 menções no Instagram é recusado antes de agendar", () => {
  const ig = (caption: string) => fieldsOf(validatePost(input({ targets: { instagram: { caption } } }), now));
  expect(ig("#a ".repeat(30) + "@b ".repeat(20))).toEqual([]);
  expect(ig("#a ".repeat(31))).toEqual(["instagram.caption"]);
  expect(ig("@b ".repeat(21))).toEqual(["instagram.caption"]);
});
test("ano digitado errado é recusado", () =>
  expect(fieldsOf(validatePost(input({ scheduledAt: "2150-01-04T21:00:00.000Z" }), now))).toContain("scheduledAt"));
