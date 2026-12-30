import { isValidSession, SESSION_COOKIE } from "./session";

/** No computador, aberto pelo atalho, o painel só atende este mesmo computador e dispensa login. */
export function isLocalMode(req: Request): boolean {
  return process.env.PANEL_LOCAL === "1" && process.env.NODE_ENV !== "production"
    && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.get("host") ?? "");
}

export const readCookie = (req: Request, name: string) =>
  req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

export const hasAccess = async (req: Request) => isLocalMode(req) || isValidSession(readCookie(req, SESSION_COOKIE), new Date());

/** Comandos (tudo que não é leitura) só valem vindos das telas do próprio painel. */
export function fromOwnPages(req: Request): boolean {
  if (req.method === "GET" || req.method === "HEAD") return true;
  try {
    return new URL(req.headers.get("origin") ?? "").host === req.headers.get("host");
  } catch {
    return false;
  }
}
