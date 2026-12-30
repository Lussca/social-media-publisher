import { NextResponse, type NextRequest } from "next/server";
import { fromOwnPages, hasAccess } from "@/lib/access";

// /api/tick confere a própria chave.
const OPEN = ["/login", "/api/auth/github", "/api/auth/github/callback", "/api/tick"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (OPEN.includes(pathname)) return NextResponse.next();
  if (!fromOwnPages(req)) return NextResponse.json({ error: "Pedido recusado." }, { status: 403 });
  if (await hasAccess(req)) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sua sessão terminou. Entre de novo." }, { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
