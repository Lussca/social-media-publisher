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

// Se um painel antigo ficou aberto, fecha ele. Qualquer outro programa nesse endereço fica intocado.
const running = await fetch(`${URL_LOCAL}/login`, { signal: AbortSignal.timeout(20_000) })
  .then((r) => r.text(), (e) => (e.cause?.code === "ECONNREFUSED" || e.cause?.errors?.every((x) => x.code === "ECONNREFUSED") ? null : ""));
if (running !== null) {
  if (!running.includes("Painel DelukhaTCG")) {
    console.error("Outro programa está usando o endereço localhost:3210. Feche esse programa ou reinicie o computador e tente de novo.");
    process.exit(1);
  }
  console.log("Fechando o painel que ficou aberto...");
  if (win) for (const pid of listeners()) spawnSync("taskkill", ["/PID", pid, "/T", "/F"], { stdio: "ignore" });
  let free = false;
  for (let i = 0; i < 20 && !free; i++) {
    free = await fetch(`${URL_LOCAL}/login`, { signal: AbortSignal.timeout(5000) }).then(() => false, () => true);
    if (!free) await new Promise((r) => setTimeout(r, 500));
  }
  if (!free) {
    console.error("Não consegui fechar o painel antigo. Feche a outra janela preta e tente de novo.");
    process.exit(1);
  }
}

/** Números dos processos que atendem na porta 3210, pela lista do Windows. */
function listeners() {
  const out = spawnSync("netstat", ["-ano", "-p", "TCP"], { encoding: "utf8" }).stdout + spawnSync("netstat", ["-ano", "-p", "TCPv6"], { encoding: "utf8" }).stdout;
  const rows = out.split(/\r?\n/).map((l) => l.trim().split(/\s+/));
  // Quem está à espera de conexões tem destino com porta 0; não depende do idioma do Windows.
  return new Set(rows.filter((c) => c[0] === "TCP" && c[1]?.endsWith(":3210") && c[2]?.endsWith(":0")).map((c) => c.at(-1)).filter((pid) => /^[1-9]\d*$/.test(pid)));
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
