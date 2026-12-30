import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";
import { createSession, isValidSession, SESSION_COOKIE } from "@/lib/session";
import { GET as start } from "@/app/api/auth/github/route";
import { GET as callback } from "@/app/api/auth/github/callback/route";
import { proxy } from "@/proxy";
import { addDays, now } from "./helpers";

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "segredo-de-teste-com-mais-de-32-caracteres");
  vi.stubEnv("GITHUB_CLIENT_ID", "cid");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "csecret");
  vi.stubEnv("ALLOWED_GITHUB_ID", "42");
  vi.stubEnv("PANEL_LOCAL", "");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

test("sessão válida é aceita; ausente, adulterada, esticada ou vencida não", async () => {
  const s = await createSession(now);
  const [, sig] = s.split(".");
  expect(await isValidSession(s, now)).toBe(true);
  for (const bad of [undefined, "", `${s}x`, `${addDays(now, 900).getTime()}.${sig}`]) expect(await isValidSession(bad, now)).toBe(false);
  expect(await isValidSession(s, addDays(now, 31))).toBe(false);
});

const cookieFrom = (r: Response) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
async function begin() {
  const r = await start();
  return { url: new URL(r.headers.get("location")!), cookie: cookieFrom(r) };
}
function github(id: unknown, tokenOk = true) {
  const f = vi.fn(async (url: string) =>
    url.includes("access_token") ? Response.json(tokenOk ? { access_token: "tok" } : { error: "bad_verification_code" }) : Response.json({ id }));
  vi.stubGlobal("fetch", f);
  return f;
}
const back = (q: string, cookie = "") => callback(new Request(`https://painel.test/api/auth/github/callback?${q}`, { headers: { cookie } }));

test("início manda ao GitHub com state e PKCE, sem pedir permissões", async () => {
  const { url } = await begin();
  expect(url.origin + url.pathname).toBe("https://github.com/login/oauth/authorize");
  expect(url.searchParams.get("client_id")).toBe("cid");
  expect(url.searchParams.get("state")!.length).toBeGreaterThan(30);
  expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  expect(url.searchParams.has("scope")).toBe(false);
});
test("a conta liberada entra com sessão válida", async () => {
  github(42);
  const { url, cookie } = await begin();
  const r = await back(`code=c&state=${url.searchParams.get("state")}`, cookie);
  expect(r.headers.get("location")).toBe("/");
  const s = r.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!;
  expect(s).toMatch(/HttpOnly/i);
  expect(await isValidSession(s.split(";")[0].split("=")[1], new Date())).toBe(true);
});
test.each([["outra conta", 43], ["sem id", undefined]])("%s é recusada", async (_n, id) => {
  github(id);
  const { url, cookie } = await begin();
  const r = await back(`code=c&state=${url.searchParams.get("state")}`, cookie);
  expect(r.headers.get("location")).toBe("/login?erro=conta");
  expect(cookieFrom(r)).not.toContain(SESSION_COOKIE);
});
test("sem ALLOWED_GITHUB_ID ninguém entra", async () => {
  vi.stubEnv("ALLOWED_GITHUB_ID", "");
  github("");
  expect((await start()).headers.get("location")).toBe("/login?erro=config");
});
test("state trocado ou ausente não chega a falar com o GitHub", async () => {
  const f = github(42);
  const { url, cookie } = await begin();
  for (const [q, c] of [["code=c&state=outro", cookie], [`code=c&state=${url.searchParams.get("state")}`, ""], ["error=access_denied", cookie]])
    expect((await back(q, c)).headers.get("location")).toBe("/login?erro=falha");
  expect(f).not.toHaveBeenCalled();
});
test("código recusado pelo GitHub não entra", async () => {
  github(42, false);
  const { url, cookie } = await begin();
  expect((await back(`code=c&state=${url.searchParams.get("state")}`, cookie)).headers.get("location")).toBe("/login?erro=falha");
});

const go = (path: string, headers: Record<string, string> = {}, method = "GET") =>
  proxy(new NextRequest(`http://localhost:3210${path}`, { method, headers: { host: "localhost:3210", ...headers } }));
const passes = (r: Response) => r.headers.get("x-middleware-next") === "1";

test("sem sessão: tela vai para o login e API devolve 401", async () => {
  expect((await go("/")).headers.get("location")).toContain("/login");
  expect((await go("/api/posts", { origin: "http://localhost:3210" }, "POST")).status).toBe(401);
});
test("modo local abre direto, mas só por localhost", async () => {
  vi.stubEnv("PANEL_LOCAL", "1");
  expect(passes(await go("/"))).toBe(true);
  expect(passes(await go("/", { host: "site-malicioso.com" }))).toBe(false);
});
test("modo local nunca vale em produção", async () => {
  vi.stubEnv("PANEL_LOCAL", "1");
  vi.stubEnv("NODE_ENV", "production");
  expect(passes(await go("/"))).toBe(false);
});
test("outro site não consegue mandar comandos ao painel", async () => {
  vi.stubEnv("PANEL_LOCAL", "1");
  expect((await go("/api/posts", { origin: "https://site-malicioso.com" }, "POST")).status).toBe(403);
  expect((await go("/api/posts", {}, "POST")).status).toBe(403);
  expect(passes(await go("/api/posts", { origin: "http://localhost:3210" }, "POST"))).toBe(true);
});

test("/api/tick só atende com a chave do agendador", async () => {
  const { POST } = await import("@/app/api/tick/route");
  const call = (h?: string) => POST(new Request("http://x/api/tick", { method: "POST", headers: h ? { authorization: h } : {} }));
  vi.stubEnv("CRON_SECRET", "chave-longa-do-agendador");
  expect(passes(await go("/api/tick", {}, "POST"))).toBe(true);
  for (const h of [undefined, "Bearer errada", "chave-longa-do-agendador"]) expect((await call(h)).status).toBe(401);
  vi.stubEnv("CRON_SECRET", "");
  expect((await call("Bearer ")).status).toBe(401);
});
