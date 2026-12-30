// Cria as chaves secretas do painel. Rode no seu computador e cole o resultado na Vercel.
import { randomBytes } from "node:crypto";

console.log(`SESSION_SECRET=${randomBytes(32).toString("hex")}
TOKEN_ENCRYPTION_KEY=${randomBytes(32).toString("base64")}
CRON_SECRET=${randomBytes(24).toString("hex")}`);
