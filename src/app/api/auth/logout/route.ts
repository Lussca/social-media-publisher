import { cookie, redirectTo } from "@/lib/github-login";
import { SESSION_COOKIE } from "@/lib/session";

export const POST = () => redirectTo("/login", [cookie(SESSION_COOKIE, "", 0)]);
