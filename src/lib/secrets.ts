import { hkdfSync } from "node:crypto";

/**
 * As chaves internas nascem do segredo do OAuth App do GitHub, que o painel já precisa ter.
 * Cada uma pode ser definida à mão na variável de mesmo nome. Trocar o segredo do GitHub troca todas:
 * encerra as sessões, pede para reconectar o Instagram e muda a chave do agendador.
 */
function derive(label: string): Buffer | null {
  const root = process.env.GITHUB_CLIENT_SECRET ?? "";
  return root.length >= 20 ? Buffer.from(hkdfSync("sha256", root, "painel-delukhatcg", label, 32)) : null;
}

const text = (name: string, label: string, min: number): string | null => {
  const own = process.env[name];
  return own ? (own.length >= min ? own : null) : (derive(label)?.toString("hex") ?? null);
};

export const sessionSecret = () => text("SESSION_SECRET", "sessao", 32);
export const cronSecret = () => text("CRON_SECRET", "agendador", 16);
export function encryptionKey(): Buffer | null {
  const own = process.env.TOKEN_ENCRYPTION_KEY;
  if (!own) return derive("instagram");
  const key = Buffer.from(own, "base64");
  return key.length === 32 ? key : null;
}
