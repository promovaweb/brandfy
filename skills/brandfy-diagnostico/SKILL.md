---
name: brandfy-diagnostico
description: Levanta materiais, procedência e lacunas de uma marca. Use antes de criar, redesenhar, organizar ou auditar uma identidade existente.
---

# Diagnosticar a marca

## Protocolo operacional

- **Plano e progresso:** planejar o levantamento de materiais, entrevistas, pesquisa e relatório.
- **Fontes de verdade:** ler `.brandfy/`, `brand/`, a síntese da
  skill `brandfy-entrevista` quando existir, os arquivos citados pelo usuário e
  [levantamento.md](references/levantamento.md).
- **Escopo e idempotência:** não mover, renomear ou converter ativos durante o
  diagnóstico.
- **Validação:** conferir cada achado no arquivo original e separar fato,
  hipótese e pendência.
- **Resumo final:** registrar cobertura, conflitos, prioridades e próximas
  skills.

## Fluxo

1. Levantar arquivos, dimensões, formatos, versões, cores, fontes e
   fotografias.
2. Registrar autoria, licença, consentimento de imagem e fonte de cada ativo.
3. Comparar o uso atual nos principais canais com o manual existente.
4. Identificar o que já está aprovado, o que diverge e o que ainda não existe.
5. Comparar as respostas da entrevista com a prática observada. Marcar
   convergência, conflito e ausência de comprovação.
6. Preencher `.brandfy/diagnostico.md` com comprovações e caminhos relativos.
7. Recomendar somente as skills necessárias para fechar as lacunas.

Abra o manual, os vetores, os PNGs e o CSS para confirmar o conteúdo, porque um
nome de arquivo correto pode esconder uma versão antiga. Registre a divergência
em `.brandfy/diagnostico.md` e indique a skill que poderá corrigi-la.

## Raciocínio do especialista

Avaliar quatro tipos de patrimônio: reconhecimento que merece preservação,
inconsistência que causa ruído, ausência que impede execução e restrição que
limita uma solução. Não confundir preferência interna com reconhecimento do
público. Para cada achado, registrar comprovação, impacto, urgência, dependência
e custo provável de não agir.
