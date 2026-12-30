import { PostForm } from "@/components/PostForm";
import { validDay } from "@/lib/calendar";

export default async function NewPost({ searchParams }: { searchParams: Promise<{ d?: string | string[] }> }) {
  const { d } = await searchParams;
  return <PostForm day={validDay(typeof d === "string" ? d : undefined)} />;
}
