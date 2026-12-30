# Colocar o painel no ar

Faça na ordem. Senhas, chaves e tokens você cola direto nos sites indicados. Nunca em conversas, prints ou no GitHub.

Os nomes dos botões podem mudar um pouco com o tempo.

## 1. Criar o projeto na Vercel
1. Em https://vercel.com, clique em **Add New > Project**.
2. Importe o repositório `social-media-publisher` e clique em **Deploy**, sem mudar nada.
3. Anote o endereço criado, por exemplo `https://social-media-publisher-xxxx.vercel.app`. Use o endereço principal, em **Settings > Domains**.

Abrir agora vai mostrar "O login ainda não foi configurado". É o esperado.

## 2. Banco de dados e vídeos
No projeto da Vercel, aba **Storage**:
1. **Create Database > Turso**. Plano grátis. Conecte ao projeto, ambiente **Production**. Use um banco novo, não o do Card Pool.
2. **Create Database > Blob**. Acesso **Public** (o Instagram precisa conseguir baixar o vídeo). Conecte ao projeto, ambiente **Production**, e marque a opção **Add a read-write token env var to this connection**.

Confira em **Settings > Environment Variables** se existem `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` e `BLOB_READ_WRITE_TOKEN`, exatamente com esses nomes.

## 3. Login com GitHub
1. Em https://github.com/settings/developers, vá em **OAuth Apps > New OAuth App**.
2. Preencha:
   - Application name: `Painel DelukhaTCG`
   - Homepage URL: o endereço do passo 1
   - Authorization callback URL: o endereço do passo 1 seguido de `/api/auth/github/callback`
3. Clique em **Register application** e depois em **Generate a new client secret**. Deixe a página aberta para o próximo passo.

## 4. Chaves
1. No terminal, na pasta do painel, rode `node scripts/gerar-chaves.mjs`. Aparecem três linhas.
2. Na Vercel, em **Settings > Environment Variables**, ambiente **Production**, crie:

| Nome | Valor |
|---|---|
| `SESSION_SECRET` | da primeira linha |
| `TOKEN_ENCRYPTION_KEY` | da segunda linha |
| `CRON_SECRET` | da terceira linha (vai ser usado de novo no passo 7) |
| `GITHUB_CLIENT_ID` | Client ID do passo 3 |
| `GITHUB_CLIENT_SECRET` | o segredo do passo 3 |
| `ALLOWED_GITHUB_ID` | `75452093` (número público da conta Lussca) |

Copie só o que vem depois do `=`. Não crie `PANEL_LOCAL` na Vercel.

3. Em **Deployments**, no mais recente, menu **... > Redeploy**. As chaves só valem depois disso.

## 5. Entrar
Abra o endereço do painel e clique em **Entrar com GitHub**. O calendário deve aparecer.

## 6. Conectar o Instagram
Antes: a conta precisa ser **profissional** e **pública**.
1. Em https://developers.facebook.com/apps, clique em **Create App** e escolha o caso de uso de **mensagens e conteúdo no Instagram**.
2. Abra **API setup with Instagram login**.
3. Em **Generate access tokens**, clique em **Add account** e entre com o Instagram do DelukhaTCG. Se ele pedir convite de testador, aceite no Instagram pela web, em **Settings > Website permissions > Apps and websites > Tester invites**.
4. A permissão `instagram_business_content_publish` precisa estar incluída.
5. Clique em **Generate token** e copie. Ele só aparece uma vez.
6. No painel, abra **Ajustes**, cole e clique em **Conectar**. Deve aparecer o @ da conta.

## 7. Agendador
1. Em https://console.cron-job.org, crie um **cronjob**:
   - URL: o endereço do painel seguido de `/api/tick`
   - Horário: a cada minuto
   - Em **Advanced**: método **POST** e um cabeçalho `Authorization` com o valor `Bearer ` seguido do `CRON_SECRET`
2. Use **Test run**. O certo é a resposta **202**. Se vier 401, o cabeçalho está diferente da chave.

## 8. Teste real
Crie uma postagem só com Instagram, com um vídeo curto, para uns 5 minutos à frente. Ela passa de agendado para publicando e publicado.

## Bom saber
- Entre sempre pelo endereço principal do passo 1. O login não funciona nos outros endereços que a Vercel cria.
- Para encerrar o acesso em todos os aparelhos, troque `SESSION_SECRET` na Vercel e faça Redeploy.
- Se trocar `TOKEN_ENCRYPTION_KEY`, será preciso conectar o Instagram de novo.

## Se der problema
- **O login ainda não foi configurado:** falta alguma variável do passo 4 ou o Redeploy.
- **Volta para o login com "não foi concluído":** confira o endereço de callback do passo 3.
- **Vídeo não envia:** confira `BLOB_READ_WRITE_TOKEN`.
- **Reel aparece como atrasado:** veja em **Ajustes** a última chamada do agendador e confira o cron-job.org.
