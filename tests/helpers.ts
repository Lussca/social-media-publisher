import { createClient } from "@libsql/client";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "@/lib/db";
import type { PostInput } from "@/lib/posts/types";

export async function testDb() {
  const file = join(mkdtempSync(join(tmpdir(), "dp-")), "test.db");
  const db = createClient({ url: `file:${file}` });
  await migrate(db);
  return db;
}

export const now = new Date("2027-01-04T12:00:00.000Z");
export const addMinutes = (d: Date, n: number) => new Date(d.getTime() + n * 60_000);
export const addDays = (d: Date, n: number) => addMinutes(d, n * 1440);
export const VIDEO = "https://abc123.public.blob.vercel-storage.com/video-x1.mp4";

export function input(over: Partial<PostInput> = {}): PostInput {
  return {
    title: "Abrindo a coleção nova",
    scheduledAt: "2027-01-04T21:00:00.000Z",
    videoUrl: VIDEO,
    videoType: "video/mp4",
    targets: {
      instagram: { caption: "Legenda IG" },
      youtube: { title: "Título YT", description: "Descrição", tags: ["pokemon tcg", "delukhatcg"] },
      tiktok: { caption: "Legenda TT" },
    },
    ...over,
  };
}
