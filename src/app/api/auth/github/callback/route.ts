import { timingSafeEqual } from "node:crypto";
import { readCookie } from "@/lib/access";
import { cookie, githubConfig, redirectTo, STATE_COOKIE } from "@/lib/github-login";
import { createSession, SESSION_COOKIE, SESSION_DAYS } from "@/lib/session";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function accountId(code: string, verifier: string, config: { clientId: string; clientSecret: string }): Promise<string> {
  const signal = AbortSignal.timeout(10_000);
  const t = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST", signal, headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ client_id: config.clientId, client_secret: config.clientSecret, code, code_verifier: verifier }),
  });
  const token = (await t.json()).access_token;
  if (!token) throw new Error("O GitHub recusou o código de login.");
  const u = await fetch("https://api.github.com/user", { signal, headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "painel-delukhatcg" } });
  if (!u.ok) throw new Error(`O GitHub respondeu ${u.status}.`);
  return String((await u.json()).id);
}

export async function GET(req: Request) {
  const clear = cookie(STATE_COOKIE, "", 0, "/api/auth");
  const config = githubConfig();
  if (!config) return redirectTo("/login?erro=config", [clear]);
  const q = new URL(req.url).searchParams;
  const [state, verifier] = (readCookie(req, STATE_COOKIE) ?? "").split(".");
  const code = q.get("code");
  if (!code || !state || !verifier || !same(state, q.get("state") ?? "")) return redirectTo("/login?erro=falha", [clear]);
  try {
    // Compara o número da conta, que não muda; o nome de usuário pode ser trocado e reaproveitado.
    if ((await accountId(code, verifier, config)) !== config.allowedId) return redirectTo("/login?erro=conta", [clear]);
    return redirectTo("/", [clear, cookie(SESSION_COOKIE, await createSession(new Date()), SESSION_DAYS * 86_400)]);
  } catch (e) {
    console.error("Login com GitHub falhou:", e instanceof Error ? e.message : "erro desconhecido");
    return redirectTo("/login?erro=falha", [clear]);
  }
}
