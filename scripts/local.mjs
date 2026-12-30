// Abre o painel neste computador: prepara a configuração, instala o que falta e inicia.
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";

const URL_LOCAL = "http://localhost:3210";
const win = process.platform === "win32";

if (Number(process.versions.node.split(".")[0]) < 22) {
  console.error(`O painel precisa do Node 22 ou mais novo. Aqui está o ${process.versions.node}. Baixe a versão LTS em https://nodejs.org`);
  process.exit(1);
}

// Busca a versão nova do GitHub. Sem internet ou com arquivos mexidos, abre a versão que já está aqui.
if (existsSync(".git")) {
  console.log("Procurando atualizações...");
  const pull = spawnSync("git", ["pull", "--ff-only", "--quiet"], { stdio: ["ignore", "ignore", "pipe"], encoding: "utf8", timeout: 60_000 });
  if (pull.status === 0) console.log("Painel na versão mais nova.");
  else console.log(`Não deu para atualizar agora. Abrindo a versão deste computador.\n${pull.stderr?.trim() ?? ""}`);
}

if (!existsSync(".env.local")) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  let pin = "";
  while (!/^\d{6,}$/.test(pin)) pin = (await rl.question("Escolha um PIN para o painel (6 números ou mais): ")).trim();
  rl.close();
  writeFileSync(".env.local", `PANEL_PIN=${pin}\nSESSION_SECRET=${randomBytes(32).toString("hex")}\n`);
  console.log("PIN salvo só neste computador, no arquivo .env.local.");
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

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "localhost", "-p", "3210"], { stdio: "inherit" });
server.on("exit", (code) => process.exit(code ?? 0));

for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  const up = await fetch(`${URL_LOCAL}/login`).then((r) => r.ok, () => false);
  if (!up) continue;
  console.log(`\nPainel aberto em ${URL_LOCAL}\nPara fechar, feche esta janela.\n`);
  if (win) spawn("cmd", ["/c", "start", "", URL_LOCAL], { stdio: "ignore" });
  break;
}
