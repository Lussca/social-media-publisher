// Abre o painel neste computador, sem login: instala o que falta e inicia.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const URL_LOCAL = "http://localhost:3210";
const win = process.platform === "win32";

if (Number(process.versions.node.split(".")[0]) < 22) {
  console.error(`O painel precisa do Node 22 ou mais novo. Aqui está o ${process.versions.node}. Baixe a versão LTS em https://nodejs.org`);
  process.exit(1);
}

// Busca a versão nova do GitHub. Sem internet ou com arquivos mexidos, abre a versão que já está aqui.
const head = () => spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).stdout;
if (existsSync(".git") && !process.env.PANEL_UPDATED) {
  const before = head();
  console.log("Procurando atualizações...");
  const pull = spawnSync("git", ["pull", "--ff-only", "--quiet"], { stdio: ["ignore", "ignore", "pipe"], encoding: "utf8", timeout: 60_000 });
  if (pull.status === 0) console.log("Painel na versão mais nova.");
  else console.log(`Não deu para atualizar agora. Abrindo a versão deste computador.\n${pull.stderr?.trim() ?? ""}`);
  // Se algo mudou, recomeça com o atalho novo.
  if (head() !== before) {
    const again = spawnSync(process.execPath, ["scripts/local.mjs"], { stdio: "inherit", env: { ...process.env, PANEL_UPDATED: "1" } });
    process.exit(again.status ?? 1);
  }
}

// Reinstala quando a lista de pacotes muda, por exemplo depois de atualizar o painel.
const STAMP = "node_modules/.painel";
const lock = createHash("sha256").update(readFileSync("package-lock.json")).digest("hex");
if (!existsSync(STAMP) || readFileSync(STAMP, "utf8") !== lock) {
  console.log("Instalando o que falta. Só acontece na primeira vez e em algumas atualizações.");
  const r = spawnSync("npm ci --no-audit --no-fund", { stdio: "inherit", shell: true });
  if (r.status !== 0) {
    console.error("A instalação falhou. Feche outras janelas do painel, confira a internet e tente de novo.");
    process.exit(1);
  }
  writeFileSync(STAMP, lock);
}

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "localhost", "-p", "3210"], {
  stdio: "inherit",
  env: { ...process.env, PANEL_LOCAL: "1" },
});
server.on("exit", (code) => process.exit(code ?? 0));

for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  const up = await fetch(`${URL_LOCAL}/login`).then((r) => r.ok, () => false);
  if (!up) continue;
  console.log(`\nPainel aberto em ${URL_LOCAL}\nPara fechar, feche esta janela.\n`);
  if (win) spawn("cmd", ["/c", "start", "", URL_LOCAL], { stdio: "ignore" });
  break;
}
