# Painel de Postagens DelukhaTCG Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Painel que agenda postagens, publica Reels no Instagram e prepara o envio manual para YouTube e TikTok.

**Architecture:** App Next.js único. Cada postagem tem um destino por rede, com status próprio. Um agendador externo chama `/api/tick` a cada minuto; cada chamada avança cada destino do Instagram um passo, sem esperar o processamento da Meta.

**Tech Stack:** Next.js (App Router), TypeScript, `@libsql/client` (Turso), `@vercel/blob`, `zod`, `vitest`.

**Spec:** `docs/superpowers/specs/2026-12-30-painel-postagens-design.md`

## Resumo para o Lucas

| Etapa | Tarefas | O que já funciona no fim |
|---|---|---|
| 1. Painel assistido | 1 a 5 | Criar, agendar no calendário e postar nas três redes copiando os textos |
| 2. Instagram automático | 6 a 8 | Reels saem sozinhos no horário |
| 3. No ar | 9 | Painel publicado na Vercel, com um Reel real de teste |

## Decisões tomadas durante a construção

- Etapas 1 e 2 (Tasks 1 a 8) concluídas. Falta a etapa 3 (Task 9).
- Resposta duvidosa ao publicar: antes de pedir conferência, o painel pergunta ao Instagram se o Reel saiu.
- "Mídia ainda não está pronta" ao publicar volta a esperar, porque nesse caso nada foi publicado.
- Mais de 60 minutos de atraso (painel fora do ar): não publica de surpresa; pede "Tentar de novo".
- "Tentar de novo" vale a partir daquele momento (coluna `due_at`).
- `/api/tick` responde na hora e trabalha depois, porque o agendador externo espera pouco.
- Vídeos enviados e abandonados são apagados depois de 24 horas.

## Global Constraints

- Interface em português do Brasil.
- Horários exibidos em `America/Sao_Paulo`, guardados em UTC (ISO 8601).
- Acesso: sem login no computador (`PANEL_LOCAL=1`, só localhost); login do GitHub na internet, só para `ALLOWED_GITHUB_ID`. Substitui o PIN da Task 1.
- Vídeo: `video/mp4` ou `video/quicktime`, máximo 200 MB; obrigatório só com Instagram marcado.
- Segredos apenas em variáveis de ambiente ou cifrados no banco; nunca em log, resposta ou repositório.
- Nunca repetir `media_publish` automaticamente.
- Limites: título do YouTube 100 caracteres, descrição 5000, tags 500 no total; legendas do Instagram e do TikTok 2200.
- Variáveis: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `BLOB_READ_WRITE_TOKEN`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `ALLOWED_GITHUB_ID`, `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`.

## Review Focus

1. Resposta perdida em `media_publish`: vira `needs_check`, sem segundo post (Tarefa 7).
2. Duas chamadas simultâneas do agendador: só uma processa o destino (Tarefa 7).
3. Editar ou cancelar depois que a publicação começou: recusado com aviso (Tarefa 3).
4. Data no passado ou perto da meia-noite: passado é recusado e o dia não muda por fuso (Tarefa 2).
5. Token do Instagram vencido: destino falha com instrução para reconectar (Tarefa 7).

## Estrutura de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `src/lib/db.ts` | Conexão e criação das tabelas |
| `src/lib/posts/types.ts`, `validate.ts`, `time.ts` | Tipos, validação e fuso |
| `src/lib/posts/repo.ts` | Ler e gravar postagens |
| `src/lib/auth.ts`, `src/middleware.ts` | PIN e sessão |
| `src/lib/assisted.ts` | Campos para copiar e links |
| `src/lib/instagram/client.ts`, `token.ts` | API da Meta e token |
| `src/lib/publisher.ts` | Máquina de estados do agendador |
| `src/lib/cleanup.ts` | Apagar vídeos antigos |
| `src/app/**` | Telas e rotas |

---

### Task 1: Projeto, banco e PIN

**Files:** Create: projeto Next.js, `src/lib/db.ts`, `src/lib/auth.ts`, `src/middleware.ts`, `src/app/login/page.tsx`, `src/app/api/login/route.ts`, `.env.example`. Test: `tests/auth.test.ts`

**Interfaces:**
- Produces: `getDb(): Client`; `migrate(db: Client): Promise<void>`; `verifyPin(db: Client, pin: string, now: Date): Promise<"ok" | "wrong" | "locked">`; `createSession(now: Date): Promise<string>`; `isValidSession(cookie: string | undefined, now: Date): Promise<boolean>`

Tabelas:
- `posts(id, title, scheduled_at, video_url, video_type, created_at, updated_at)`
- `targets(id, post_id, network, status, fields_json, container_id, container_created_at, external_id, error, locked_until, published_at)`, com `UNIQUE(post_id, network)`
- `settings(key, value, updated_at)`

- [ ] **Step 1:** Criar o projeto com `npx create-next-app@latest . --ts --app --src-dir --eslint` e instalar `@libsql/client @vercel/blob zod` e `vitest` (dev). A pasta `docs` já existe: gerar em pasta temporária e mover para cá.
- [ ] **Step 2: Escrever os testes que falham**, usando banco `:memory:` e `PANEL_PIN=482913`

```ts
test("aceita o PIN correto", async () => expect(await verifyPin(db, "482913", now)).toBe("ok"));
test("bloqueia após 5 erros, mesmo com o PIN certo", async () => {
  for (let i = 0; i < 5; i++) await verifyPin(db, "000000", now);
  expect(await verifyPin(db, "482913", now)).toBe("locked");
  expect(await verifyPin(db, "482913", addMinutes(now, 16))).toBe("ok");
});
test("recusa sessão adulterada", async () =>
  expect(await isValidSession((await createSession(now)) + "x", now)).toBe(false));
test("sessão vence em 30 dias", async () =>
  expect(await isValidSession(await createSession(now), addDays(now, 31))).toBe(false));
```

- [ ] **Step 3:** Rodar `npx vitest run tests/auth.test.ts`. Esperado: FAIL.
- [ ] **Step 4:** Implementar. Sessão é a data de expiração assinada com HMAC-SHA256 (Web Crypto), em cookie `httpOnly`, `secure`, `sameSite=lax`. Erros de PIN ficam em `settings`. O middleware protege tudo, exceto `/login`, `/api/login`, `/api/tick`, `/api/upload` e arquivos estáticos. `/api/upload` verifica a sessão por conta própria (Task 4).
- [ ] **Step 5:** Rodar o teste. Esperado: PASS.
- [ ] **Step 6:** Commit `feat: base do painel com PIN`.

### Task 2: Regras da postagem

**Files:** Create: `src/lib/posts/types.ts`, `validate.ts`, `time.ts`. Test: `tests/validate.test.ts`

**Interfaces:**
- Produces:

```ts
type Network = "instagram" | "youtube" | "tiktok";
type TargetStatus = "draft" | "scheduled" | "processing" | "publishing" | "todo" | "published" | "failed" | "needs_check";
type Fields = { caption?: string; title?: string; description?: string; tags?: string[] };
type PostInput = { title: string; scheduledAt: string; videoUrl?: string; videoType?: string; targets: Partial<Record<Network, Fields>> };
type Target = { id: string; postId: string; network: Network; status: TargetStatus; fields: Fields; containerId?: string; containerCreatedAt?: string; externalId?: string; error?: string; publishedAt?: string };
type Post = { id: string; title: string; scheduledAt: string; videoUrl?: string; videoType?: string; targets: Target[] };
validatePost(input: PostInput, now: Date): { field: string; message: string }[]
localToUtc(date: string, time: string): string
utcToLocal(iso: string): { date: string; time: string }
```

- [ ] **Step 1: Testes que falham**

```ts
test("23:30 em São Paulo vira o dia seguinte em UTC e volta igual", () => {
  expect(localToUtc("2027-01-04", "23:30")).toBe("2027-01-05T02:30:00.000Z");
  expect(utcToLocal("2027-01-05T02:30:00.000Z")).toEqual({ date: "2027-01-04", time: "23:30" });
});
test("recusa data no passado", () => expect(fieldsOf(validatePost(past, now))).toContain("scheduledAt"));
test("Instagram exige vídeo", () => expect(fieldsOf(validatePost(igNoVideo, now))).toContain("videoUrl"));
test("YouTube sem vídeo é aceito", () => expect(validatePost(ytNoVideo, now)).toEqual([]));
test("exige ao menos uma rede", () => expect(fieldsOf(validatePost(noTargets, now))).toContain("targets"));
test("título do YouTube com 101 caracteres é recusado", () =>
  expect(fieldsOf(validatePost(ytTitle101, now))).toContain("youtube.title"));
test("legenda com 2201 caracteres é recusada", () =>
  expect(fieldsOf(validatePost(igCaption2201, now))).toContain("instagram.caption"));
```

- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar com `zod` e `Intl.DateTimeFormat` para o fuso.
- [ ] **Step 4:** Rodar. Esperado: PASS. Commit `feat: regras da postagem`.

### Task 3: Guardar postagens

**Files:** Create: `src/lib/posts/repo.ts`. Test: `tests/repo.test.ts`

**Interfaces:**
- Consumes: tipos da Task 2, `migrate` da Task 1
- Produces: `savePost(db, input: PostInput, id?: string): Promise<Post>`; `confirmPost(db, id): Promise<Post>`; `getPost(db, id): Promise<Post | null>`; `listPosts(db, fromUtc: string, toUtc: string): Promise<Post[]>`; `deletePost(db, id): Promise<void>`; `markPublished(db, targetId, now: Date): Promise<void>`; `retryTarget(db, targetId): Promise<void>`; classe `PostLockedError`

- [ ] **Step 1: Testes que falham**
  - `savePost` cria todos os destinos como `draft`
  - `confirmPost` muda Instagram para `scheduled` e YouTube/TikTok para `todo`
  - editar ou excluir com o Instagram em `processing`, `publishing`, `published` ou `needs_check` lança `PostLockedError`
  - `markPublished` aceita `todo` e `needs_check`; recusa `scheduled`
  - `retryTarget` aceita `failed` e `needs_check`, volta para `scheduled` e limpa `containerId`, `containerCreatedAt` e `error`
- [ ] **Step 2:** Rodar `npx vitest run tests/repo.test.ts`. Esperado: FAIL.
- [ ] **Step 3:** Implementar; gravação de postagem e destinos em uma transação. Editar preserva os status `todo` e `published` das redes assistidas.
- [ ] **Step 4:** Rodar. Esperado: PASS. Commit `feat: guardar postagens`.

### Task 4: Criar postagem e enviar vídeo

**Files:** Create: `src/app/posts/new/page.tsx`, `src/app/posts/[id]/edit/page.tsx`, `src/components/PostForm.tsx`, `src/app/api/posts/route.ts`, `src/app/api/posts/[id]/route.ts`, `src/app/api/posts/[id]/confirm/route.ts`, `src/app/api/upload/route.ts`. Test: `tests/api-posts.test.ts`

**Interfaces:**
- Consumes: `validatePost`, `savePost`, `confirmPost`, `isValidSession`
- Produces: `POST /api/posts`, `PUT|DELETE /api/posts/:id`, `POST /api/posts/:id/confirm`

- [ ] **Step 1: Testes que falham:** entrada inválida devolve 400 com a lista de campos; válida devolve 201; `PostLockedError` devolve 409; `/api/upload` sem sessão devolve 401; confirmar com horário já passado devolve 400.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar as rotas. O vídeo vai do navegador direto ao Blob com `upload` de `@vercel/blob/client`, com sufixo aleatório no nome, acesso público e os tipos e o tamanho das Global Constraints. A geração do token de envio exige sessão válida; o aviso de conclusão do Blob é validado por `handleUpload`.
- [ ] **Step 4:** Implementar o formulário: legenda base copiada para cada rede até ela ser editada, contador de caracteres, barra de progresso, resumo final e botão "Confirmar agendamento".
- [ ] **Step 5:** Rodar os testes. Esperado: PASS. Criar uma postagem pelo navegador e conferir que ela reabre igual. Commit `feat: criar postagem`.

### Task 5: Calendário e modo assistido

**Files:** Create: `src/app/page.tsx`, `src/components/Calendar.tsx`, `src/lib/assisted.ts`, `src/app/posts/[id]/prepare/[network]/page.tsx`, `src/components/CopyField.tsx`, `src/app/api/targets/[id]/published/route.ts`. Test: `tests/assisted.test.ts`

**Interfaces:**
- Consumes: `listPosts`, `getPost`, `markPublished`
- Produces: `assistedView(post: Post, network: "youtube" | "tiktok"): { fields: { label: string; value: string }[]; openUrl: string }`

- [ ] **Step 1: Testes que falham**

```ts
test("YouTube traz título, descrição e tags", () => {
  const v = assistedView(post, "youtube");
  expect(v.fields.map(f => f.label)).toEqual(["Título", "Descrição", "Tags"]);
  expect(v.fields[2].value).toBe("pokemon tcg, delukhatcg");
  expect(v.openUrl).toBe("https://studio.youtube.com");
});
test("TikTok traz só a legenda", () => {
  const v = assistedView(post, "tiktok");
  expect(v.fields.map(f => f.label)).toEqual(["Legenda"]);
  expect(v.openUrl).toBe("https://www.tiktok.com/tiktokstudio/upload");
});
```

- [ ] **Step 2:** Rodar. Esperado: FAIL. Implementar `assistedView`. Rodar. Esperado: PASS.
- [ ] **Step 3:** Implementar calendário mensal, com lista no celular. Rótulos: `draft` rascunho, `scheduled` agendado, `processing` e `publishing` publicando, `todo` falta publicar, `published` publicado, `failed` erro, `needs_check` conferir. `todo` com horário vencido aparece como "atrasado".
- [ ] **Step 4:** Implementar a tela "Preparar" conforme o esboço da spec; "Baixar vídeo" só aparece se houver vídeo.
- [ ] **Step 5:** Abrir as telas em 390 px e 1280 px, copiar cada campo e marcar como publicado. Commit `feat: calendário e modo assistido`.

**Fim da etapa 1: mostrar ao Lucas antes de seguir.**

### Task 6: Cliente e token do Instagram

**Files:** Create: `src/lib/instagram/client.ts`, `src/lib/instagram/token.ts`, `src/app/settings/page.tsx`, `src/app/api/settings/instagram/route.ts`. Test: `tests/instagram.test.ts`

**Interfaces:**
- Produces:

```ts
class InstagramError extends Error { kind: "auth" | "rejected" | "temporary" | "unknown" }
createInstagramClient(token: string, fetchFn?: typeof fetch): {
  me(): Promise<{ id: string; username: string }>;
  createReel(igId: string, videoUrl: string, caption: string): Promise<string>;
  containerStatus(id: string): Promise<"IN_PROGRESS" | "FINISHED" | "ERROR" | "EXPIRED" | "PUBLISHED">;
  publish(igId: string, containerId: string): Promise<string>;
}
saveToken(db, token: string, now: Date): Promise<{ username: string }>
getToken(db): Promise<{ token: string; igId: string } | null>
refreshTokenIfDue(db, now: Date, fetchFn?: typeof fetch): Promise<"refreshed" | "not_due" | "failed">
```

Endpoints em `https://graph.instagram.com/<versão>`: `GET /me?fields=user_id,username`; `POST /{igId}/media` com `media_type=REELS`, `video_url`, `caption`; `GET /{containerId}?fields=status_code`; `POST /{igId}/media_publish` com `creation_id`. Renovação sem versão: `GET /refresh_access_token?grant_type=ig_refresh_token`. Fixar a versão atual da API numa constante, conferida na documentação da Meta ao implementar.

- [ ] **Step 1: Testes que falham** (com `fetch` falso)
  - `createReel` envia os três parâmetros acima e devolve o id
  - erro de API com código 190 vira `auth`; outro 4xx vira `rejected`; 429 ou 5xx vira `temporary`; falha de rede ou tempo esgotado vira `unknown`
  - token salvo não aparece em texto puro na tabela `settings`
  - renova quando a última renovação tem 7 dias ou mais; não renova com 6 dias
  - nenhuma mensagem de erro contém o token
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar. Cifra AES-256-GCM com `TOKEN_ENCRYPTION_KEY` (32 bytes em base64). `saveToken` chama `me()` antes de gravar. Tempo limite de 20 s por chamada.
- [ ] **Step 4:** Tela de ajustes: campo de senha para colar o token, @ conectado, última renovação e aviso se ela falhar. O token nunca volta para o navegador.
- [ ] **Step 5:** Rodar. Esperado: PASS. Commit `feat: conexão com o Instagram`.

### Task 7: Publicação automática

**Files:** Create: `src/lib/publisher.ts`, `src/app/api/tick/route.ts`, `src/app/api/targets/[id]/retry/route.ts`. Test: `tests/publisher.test.ts`

**Interfaces:**
- Consumes: cliente e token da Task 6, `retryTarget`
- Produces: `runTick(db: Client, now: Date, makeClient?: typeof createInstagramClient): Promise<{ processed: number }>`

Transições, uma por chamada:

| De | Condição | Para |
|---|---|---|
| `scheduled` | horário chegou, contêiner criado | `processing` |
| `processing` | `IN_PROGRESS` há menos de 30 min | `processing` |
| `processing` | `ERROR`, `EXPIRED` ou 30 min sem terminar | `failed` |
| `processing` | `FINISHED` | grava `publishing`, chama `media_publish`, depois `published` |
| `publishing` | encontrado em nova chamada, com a trava vencida | `needs_check` |

Erro ao criar contêiner ou consultar status: `temporary` e `unknown` mantêm o estado e tentam na próxima chamada, até 30 min após o horário marcado; `auth` e `rejected` vão para `failed`. Erro em `media_publish`: `auth` e `rejected` vão para `failed`; `temporary` e `unknown` vão para `needs_check`.

- [ ] **Step 1: Testes que falham**

```ts
test("publica em chamadas sucessivas", async () => {
  await runTick(db, now, fake); expect(await status()).toBe("processing");
  await runTick(db, plus1min, fake); expect(await status()).toBe("published");
});
test("não toca em postagem futura nem em rascunho", ...); // status inalterado, 0 chamadas à API
test("duas chamadas simultâneas criam um só contêiner", async () => {
  await Promise.all([runTick(db, now, fake), runTick(db, now, fake)]);
  expect(fake.createReelCalls).toBe(1);
});
test("resposta perdida ao publicar vira needs_check e não repete", async () => {
  fake.publishError = "unknown";
  await runTick(db, now, fake); await runTick(db, plus1min, fake); await runTick(db, plus10min, fake);
  expect(await status()).toBe("needs_check");
  expect(fake.publishCalls).toBe(1);
});
test("token vencido falha com instrução", ...); // failed; error = "Reconecte o Instagram em Ajustes."
test("contêiner parado por 30 min falha", ...); // failed
```

  Também testar que `/api/tick` sem `Authorization: Bearer <CRON_SECRET>` devolve 401.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar. Trava com um único `UPDATE targets SET locked_until = :now+2min WHERE id = :id AND status = :status AND (locked_until IS NULL OR locked_until < :now)`, seguindo só se uma linha mudou; liberar ao terminar a transição. Processar no máximo 3 destinos por chamada, em paralelo.
- [ ] **Step 4:** Em `failed`, mostrar o motivo e "Tentar de novo". Em `needs_check`, mostrar "Confira no Instagram se o Reel saiu", com "Saiu" (`markPublished`) e "Não saiu, tentar de novo" (`retryTarget`).
- [ ] **Step 5:** Rodar. Esperado: PASS. Commit `feat: publicação automática no Instagram`.

### Task 8: Limpeza e renovação do token

**Files:** Create: `src/lib/cleanup.ts`. Modify: `src/app/api/tick/route.ts`. Test: `tests/cleanup.test.ts`

**Interfaces:**
- Consumes: `refreshTokenIfDue`
- Produces: `cleanupVideos(db: Client, now: Date, del: (url: string) => Promise<void>): Promise<number>`

- [ ] **Step 1: Testes que falham:** apaga com todas as redes publicadas há 24 h ou mais; mantém com 23 h; mantém se houver `todo`, `failed` ou `needs_check`; se `del` falhar, mantém `video_url` para tentar depois.
- [ ] **Step 2:** Rodar. Esperado: FAIL. Implementar. Rodar. Esperado: PASS.
- [ ] **Step 3:** Chamar limpeza e renovação no `/api/tick` no máximo uma vez por hora, com a última execução em `settings`. Falha em uma não impede a publicação.
- [ ] **Step 4:** Commit `feat: limpeza de vídeos e renovação do token`.

### Task 9: Colocar no ar

**Files:** Create: `README.md`, `docs/configuracao.md`

- [ ] **Step 1:** Rodar `npx vitest run && npx tsc --noEmit && npm run build`. Esperado: tudo passa.
- [ ] **Step 2:** Escrever `docs/configuracao.md`, passo a passo para quem nunca fez: conta profissional no Instagram, app na Meta, token, Turso, Vercel Blob, variáveis e cron-job.org.
- [ ] **Step 3 (com Lucas):** Criar repositório privado, banco e projeto na Vercel. Lucas preenche os segredos.
- [ ] **Step 4 (com Lucas):** No cron-job.org, criar chamada a cada minuto para `/api/tick` com o cabeçalho `Authorization`. Esperado: resposta 200.
- [ ] **Step 5 (com Lucas):** Depois do "sim" dele para o vídeo e a legenda, agendar um Reel real para 5 minutos à frente. Esperado: aparece no Instagram e fica `published` no painel.
- [ ] **Step 6:** Commit `docs: configuração`.
