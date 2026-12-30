# Painel de Postagens DelukhaTCG: desenho

Status: abordagem aprovada por Lucas em 30/12/2026. Itens marcados **(proposta)** são decisões do Claude, abertas a correção.

## Objetivo
Preparar uma postagem uma vez e levá-la ao Instagram, YouTube e TikTok, com um calendário que mostra o que saiu e o que falta.

## Como cada rede funciona
| Rede | Modo | O que acontece |
|---|---|---|
| Instagram | Automático | Publica o Reel no horário marcado |
| YouTube | Assistido | Painel mostra título, descrição e tags com botões de copiar e abre o YouTube Studio |
| TikTok | Assistido | Painel mostra a legenda com botão de copiar e abre a página de envio do TikTok |

Nas redes assistidas, Lucas envia o vídeo e clica em "Marcar como publicado".

## O que Lucas vê
```
CALENDÁRIO
 Seg 04/01 18:00  Abrindo a coleção nova
   Instagram  publicado
   YouTube    falta publicar   [Preparar]
   TikTok     falta publicar   [Preparar]

PREPARAR: YouTube
 Título     Abrindo a coleção nova...   [Copiar]
 Descrição  ...                         [Copiar]
 Tags       pokemon tcg, ...            [Copiar]
 [Baixar vídeo] [Abrir YouTube Studio] [Marcar como publicado]
```

## Regras
- Só para as contas de Lucas. No computador abre sem login e só atende o próprio computador; na internet, login do GitHub liberado para uma única conta. (Substituiu o PIN a pedido de Lucas.)
- Nada é agendado sem ele clicar em "Confirmar agendamento".
- Legenda base preenche as três redes; cada uma pode ser ajustada.
- Horários exibidos em America/Sao_Paulo e guardados em UTC.
- Vídeo de até 200 MB no painel, obrigatório só se o Instagram estiver marcado. Para YouTube e TikTok ele é opcional, pois o arquivo já está no computador. Isso evita subir vídeo longo à toa. **(proposta)**
- O vídeo é apagado do armazenamento 24 horas depois que todas as redes marcadas forem publicadas. **(proposta)**
- Uma falha no Instagram não afeta as outras redes, e o painel mostra o motivo.
- Se não der para saber se o Instagram publicou, o painel pede conferência em vez de tentar de novo, para não duplicar o post.

## Abordagens consideradas
1. **Tudo próprio, com modo assistido (escolhida):** sem mensalidade; dois envios são manuais.
2. **Serviço já aprovado por trás do painel:** tudo automático, com mensalidade.
3. **Postar privado pela API e abrir depois:** no YouTube o vídeo fica travado; no TikTok a conta inteira teria de ficar privada a cada post.

## Base técnica (proposta)
- Next.js e TypeScript na Vercel; banco Turso, como no Card Pool.
- Vercel Blob para os vídeos: 1 GB e 10 GB de tráfego por mês no plano grátis. Não exige outra conta. Cloudflare R2 (10 GB grátis) fica como alternativa se faltar espaço.
- cron-job.org chama o painel a cada minuto. A Vercel grátis só agenda uma vez por dia.
- API do Instagram com Instagram Login, acesso padrão.

## Fora do escopo
Auditoria do YouTube (projeto posterior), API do TikTok, outras contas ou usuários, métricas, comentários, carrossel, foto e Stories.

## O que depende de Lucas
- Instagram do DelukhaTCG como conta profissional.
- Criar o app no painel da Meta e gerar o token. O token é colado por ele direto no painel, nunca no chat.
- Conta no cron-job.org.

## Riscos
- Plano grátis da Vercel: até onde sabemos, é só para uso pessoal e não comercial. Se o canal monetizar, rever o plano.
- O token do Instagram vale 60 dias. O painel renova sozinho e avisa se falhar.
- Limites grátis podem mudar; conferir na hora de publicar.
