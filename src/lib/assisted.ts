import type { Post } from "./posts/types";

export type AssistedNetwork = "youtube" | "tiktok";
export type AssistedView = { fields: { label: string; value: string }[]; openUrl: string };

export function assistedView(post: Post, network: AssistedNetwork): AssistedView {
  const f = post.targets.find((t) => t.network === network)?.fields ?? {};
  return network === "youtube"
    ? {
        fields: [
          { label: "Título", value: f.title ?? "" },
          { label: "Descrição", value: f.description ?? "" },
          { label: "Tags", value: (f.tags ?? []).join(", ") },
        ],
        openUrl: "https://studio.youtube.com",
      }
    : { fields: [{ label: "Legenda", value: f.caption ?? "" }], openUrl: "https://www.tiktok.com/tiktokstudio/upload" };
}
