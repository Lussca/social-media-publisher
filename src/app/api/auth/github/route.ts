import { createHash, randomBytes } from "node:crypto";
import { cookie, githubConfig, redirectTo, STATE_COOKIE } from "@/lib/github-login";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = githubConfig();
  if (!config) return redirectTo("/login?erro=config");
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  // Sem "scope": o painel só descobre qual conta é, sem acesso a repositórios.
  const q = new URLSearchParams({
    client_id: config.clientId, state, allow_signup: "false",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
  });
  return redirectTo(`https://github.com/login/oauth/authorize?${q}`, [cookie(STATE_COOKIE, `${state}.${verifier}`, 600, "/api/auth")]);
}
