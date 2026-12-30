# Painel DelukhaTCG

Painel para planejar postagens no Instagram, YouTube e TikTok. No YouTube e no TikTok ele deixa os textos prontos e você publica. No Instagram, publica o Reel sozinho no horário, quando está rodando na internet com a conta conectada.

## Abrir no computador (Windows)

Precisa do [Git](https://git-scm.com) e do [Node](https://nodejs.org) 22 ou mais novo.

1. Só na primeira vez, no terminal: `git clone https://github.com/Lussca/social-media-publisher`
2. Dê dois cliques em `abrir-painel.bat`. Ele busca a versão nova, instala o que faltar e abre http://localhost:3210.

No computador não há login: o painel só responde ao próprio computador. As postagens (`local.db`) ficam só nele e não vão para o GitHub.

Na internet, o acesso é pelo login do GitHub, liberado para uma única conta (`ALLOWED_GITHUB_ID`).

## Desenvolvimento

- `npm test`: testes
- `npm run build`: versão final
- Configuração: `.env.example`
- Colocar no ar: `docs/configuracao.md`
- Desenho e plano: `docs/superpowers`
