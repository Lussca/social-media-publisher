import { expect, test } from "vitest";
import { assistedView } from "@/lib/assisted";
import type { Post } from "@/lib/posts/types";
import { input } from "./helpers";

const { targets, ...rest } = input();
const post: Post = {
  ...rest, id: "p1", version: "v",
  targets: (["instagram", "youtube", "tiktok"] as const).map((network) => ({ id: network, postId: "p1", network, status: "todo", fields: targets[network]! })),
};
test("YouTube traz título, descrição e tags", () => {
  const v = assistedView(post, "youtube");
  expect(v.fields.map((f) => f.label)).toEqual(["Título", "Descrição", "Tags"]);
  expect(v.fields[2].value).toBe("pokemon tcg, delukhatcg");
  expect(v.openUrl).toBe("https://studio.youtube.com");
});
test("TikTok traz só a legenda", () => {
  const v = assistedView(post, "tiktok");
  expect(v.fields).toEqual([{ label: "Legenda", value: "Legenda TT" }]);
  expect(v.openUrl).toBe("https://www.tiktok.com/tiktokstudio/upload");
});
