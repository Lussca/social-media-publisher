import { Camera, MonitorPlay, Music2 } from "lucide-react";
import type { Network } from "@/lib/posts/types";

const ICONS = { instagram: Camera, youtube: MonitorPlay, tiktok: Music2 };
export function NetworkIcon({ network, size = 18 }: { network: Network; size?: number }) {
  const Icon = ICONS[network];
  return <Icon size={size} aria-hidden />;
}
