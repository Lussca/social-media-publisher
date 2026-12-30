import { notFound, redirect } from "next/navigation";
import { PostForm } from "@/components/PostForm";
import { getDb } from "@/lib/db";
import { getPost } from "@/lib/posts/repo";
import { isLocked } from "@/lib/posts/types";

export default async function EditPost({ params }: { params: Promise<{ id: string }> }) {
  const post = await getPost(await getDb(), (await params).id);
  if (!post) notFound();
  if (isLocked(post)) redirect("/");
  return <PostForm post={post} />;
}
