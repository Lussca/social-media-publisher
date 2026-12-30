export const STATE_COOKIE = "dp_login";

/** Null enquanto faltar configuração: sem ela, ninguém entra. */
export function githubConfig() {
  const { GITHUB_CLIENT_ID: clientId, GITHUB_CLIENT_SECRET: clientSecret, ALLOWED_GITHUB_ID: allowedId } = process.env;
  return clientId && clientSecret && allowedId && /^\d+$/.test(allowedId) ? { clientId, clientSecret, allowedId } : null;
}

export const cookie = (name: string, value: string, maxAge: number, path = "/") =>
  `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;

export function redirectTo(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ location, "cache-control": "no-store" });
  cookies.forEach((c) => headers.append("set-cookie", c));
  return new Response(null, { status: 303, headers });
}
