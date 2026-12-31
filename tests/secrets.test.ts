import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cronSecret, encryptionKey, sessionSecret } from "@/lib/secrets";

beforeEach(() => {
  for (const k of ["SESSION_SECRET", "TOKEN_ENCRYPTION_KEY", "CRON_SECRET"]) vi.stubEnv(k, "");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "a".repeat(40));
});
afterEach(() => vi.unstubAllEnvs());

test("cria três chaves fortes, diferentes e estáveis a partir do segredo do GitHub", () => {
  const all = [sessionSecret()!, encryptionKey()!.toString("hex"), cronSecret()!];
  expect(new Set(all).size).toBe(3);
  for (const k of all) expect(k).toMatch(/^[0-9a-f]{64}$/);
  expect([sessionSecret(), encryptionKey()!.toString("hex"), cronSecret()]).toEqual(all);
  vi.stubEnv("GITHUB_CLIENT_SECRET", "b".repeat(40));
  expect(sessionSecret()).not.toBe(all[0]);
});
test("sem segredo do GitHub, ou com um curto demais, não há chave", () => {
  for (const s of ["", "curto"]) {
    vi.stubEnv("GITHUB_CLIENT_SECRET", s);
    expect([sessionSecret(), encryptionKey(), cronSecret()]).toEqual([null, null, null]);
  }
});
test("chave definida à mão vale mais; se for fraca, é recusada em vez de trocada", () => {
  vi.stubEnv("SESSION_SECRET", "x".repeat(32));
  expect(sessionSecret()).toBe("x".repeat(32));
  vi.stubEnv("SESSION_SECRET", "fraca");
  vi.stubEnv("CRON_SECRET", "fraca");
  vi.stubEnv("TOKEN_ENCRYPTION_KEY", "fraca");
  expect([sessionSecret(), encryptionKey(), cronSecret()]).toEqual([null, null, null]);
});
