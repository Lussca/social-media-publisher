export const NETWORKS = ["instagram", "youtube", "tiktok"] as const;
export type Network = (typeof NETWORKS)[number];
export type TargetStatus = "draft" | "scheduled" | "processing" | "publishing" | "todo" | "published" | "failed" | "needs_check";
export type Fields = { caption?: string; title?: string; description?: string; tags?: string[] };
export type PostInput = {
  title: string;
  scheduledAt: string;
  videoUrl?: string;
  videoType?: string;
  targets: Partial<Record<Network, Fields>>;
};
export type Target = {
  id: string; postId: string; network: Network; status: TargetStatus; fields: Fields;
  containerId?: string; containerCreatedAt?: string; externalId?: string; error?: string; publishedAt?: string;
};
export type Post = { id: string; title: string; scheduledAt: string; videoUrl?: string; videoType?: string; targets: Target[]; version: string };
export type Issue = { field: string; message: string };

export const LIMITS = { caption: 2200, ytTitle: 100, ytDescription: 5000, ytTags: 500, postTitle: 120 } as const;
export const VIDEO_TYPES = ["video/mp4", "video/quicktime"];
export const VIDEO_MAX_BYTES = 200 * 1024 * 1024;
export const NETWORK_NAMES: Record<Network, string> = { instagram: "Instagram", youtube: "YouTube", tiktok: "TikTok" };
/** Com o Instagram num destes estados, a postagem não pode mais ser editada. */
export const LOCKED_STATUSES: TargetStatus[] = ["processing", "publishing", "published", "needs_check"];
export const isLocked = (p: Post) => p.targets.some((t) => t.network === "instagram" && LOCKED_STATUSES.includes(t.status));
