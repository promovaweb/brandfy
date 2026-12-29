---
name: brandfy-auditoria
description: Audita a integridade e a consistência de uma marca. Use para revisar arquivos, manual, acessibilidade, licenças e prontidão de publicação.
---

# Auditar a marca

## Protocolo operacional

- **Plano e progresso:** planejar estrutura, visual, linguagem, técnica e
  relatório.
- **Fontes de verdade:** ler `.brandfy/config.yaml`, o manual, os ativos e
  [audit-rubric.md](references/audit-rubric.md).
- **Escopo e idempotência:** auditar sem corrigir silenciosamente arquivos
  aprovados.
- **Validação:** executar o script, inspecionar amostras reais e recompilar o
  PDF.
- **Resumo final:** separar o que corrigir antes de publicar, os avisos, o
  que está certo e o que só uma pessoa pode conferir.

## Fluxo

1. Executar:

   ```bash
   node <caminho-da-skill>/scripts/audit-brand.mjs \
     --project . \
     --config .brandfy/config.yaml
   ```

   Acrescente `--json` quando outro programa for ler o resultado. O código
   de saída é 1 quando há algo para corrigir antes de publicar e 0 quando
   não há.

2. O script confere presença, formato, dimensão, transparência, hash e
   nomenclatura dos ativos, e compara as peças com as escolhas da marca:
   - campos por preencher em `.brandfy/guide.json`, `.brandfy/fonts.json` e
     `BRAND.md`, com o arquivo e o campo de cada um;
   - texto de modelo esquecido nos SVGs e HTMLs de `brand/templates/`, no
     guia web e no `BRAND.md`. Contato de exemplo é aviso. Nas peças do
     guia, os contatos de exemplo geram um aviso só, porque elas usam esses
     contatos de propósito até a troca;
   - guia desatualizado: cor, fonte ou logo atual que não aparece em
     `brand/guide/index.html`. A comparação é pelo conteúdo. A data do
     arquivo só gera aviso, porque um clone do Git muda as datas;
   - cor fora da paleta nos SVGs de `brand/templates/` e nos blocos de
     cores de `BRAND.md`. Preto, branco, `currentColor`, transparência, os
     tons da paleta e as cores do próprio logo passam;
   - fonte fora da escolha nos SVGs de `brand/templates/`, no
     `brand/global.css` e nos tokens. Fontes reserva do sistema passam.
     Arquivo de fonte ou de licença que falta em `brand/fonts/` reprova;
   - logo com `<text>`, `<script>`, imagem embutida ou endereço externo, e
     versões clara e escura idênticas;
   - contraste abaixo de 4,5 para 1 nos pares de texto e fundo que a
     paleta registra, com a conta e as cores no relatório.
3. Projeto antigo, sem `.brandfy/guide.json`, recebe um aviso único
   ("Guia web ainda não gerado") com o comando que gera o guia, e as
   conferências do guia novo são puladas. Arquivo ausente ou JSON com erro
   de escrita não interrompe a auditoria: o relatório diz qual arquivo e a
   conferência segue.
4. Conferir se `CHROMATIC.md` tem origem da cor, esquema do círculo
   cromático e escolha registrados, sem campos "Pendente".
5. Testar variantes light/dark, redução, monocromia, contraste, foco,
   estados e impressão.
6. Conferir origem, licença, consentimento, disponibilidade indicativa do
   nome e observações jurídicas.
7. Revisar voz e exemplos em canais distintos.
8. Abrir o PDF e uma amostra de cada classe de aplicação.
9. Salvar o relatório em `.brandfy/audit.md`. A auditoria só lê o projeto:
   o relatório é o único arquivo que ela grava.

O relatório abre com "Pronta para publicar", "Pronta, com avisos" ou
"Precisa de correção" e traz, nesta ordem: o que corrigir antes de
publicar, os avisos, o que está certo e o que só uma pessoa pode conferir.
Cada item diz o que está errado, em qual arquivo e como resolver. O
terminal mostra o resultado, a quantidade de cada tipo e os três
primeiros itens.

A auditoria só aprova o conjunto quando os arquivos finais, a documentação
e as aplicações observadas concordarem entre si.

## O que o agente ainda precisa olhar

O script não abre as peças nem julga o desenho. Depois de rodar a
auditoria, a pessoa ou o agente ainda precisa:

- abrir o guia web, o PDF e uma peça de cada canal e conferir cortes,
  espaçamento e proporção do logo;
- conferir área de proteção, tamanho mínimo e uso em fundo claro, escuro e
  colorido;
- confirmar autoria, licença e consentimento de cada foto, fonte e
  ilustração usada;
- ler os textos das peças e trocar os contatos de exemplo pelos contatos
  da marca;
- conferir a pesquisa indicativa do nome e encaminhar dúvida jurídica a
  profissional qualificado.

## Raciocínio do especialista

Auditar por cadeia: a escolha registrada, o arquivo de origem, a
exportação, a aplicação e a documentação precisam concordar. Separar o que
impede a publicação do que pode melhorar depois. Não reduzir a auditoria à
presença de arquivos.
