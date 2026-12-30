# Painel DelukhaTCG

Painel para planejar postagens no Instagram, YouTube e TikTok. No YouTube e no TikTok ele deixa os textos prontos e você publica. A publicação automática no Instagram ainda está em construção.

## Abrir no computador (Windows)

Precisa do [Git](https://git-scm.com) e do [Node](https://nodejs.org) 22 ou mais novo.

1. Só na primeira vez, no terminal: `git clone https://github.com/Lussca/social-media-publisher`
2. Dê dois cliques em `abrir-painel.bat`. Ele busca a versão nova, instala o que faltar e abre http://localhost:3210.

O PIN (`.env.local`) e as postagens (`local.db`) ficam só no computador e não vão para o GitHub.

## Desenvolvimento

- `npm test`: testes
- `npm run build`: versão final
- Configuração: `.env.example`
- Desenho e plano: `docs/superpowers`
