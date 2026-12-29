---
name: brandfy-tipografia-web
description: Seleciona webfonts, baixa arquivos licenciados e gera CSS tipográfico. Use para preparar fontes locais, fallbacks e escalas da marca.
---

# Preparar a tipografia para web

## Protocolo operacional

- **Plano e progresso:** planejar apresentação de opções, escolha da pessoa,
  licenças, download, CSS e testes.
- **Fontes de verdade:** ler a direção visual, o catálogo
  [google-fonts.json](assets/google-fonts.json), as licenças e
  [webfonts.md](references/webfonts.md).
- **Escopo e idempotência:** não baixar ou redistribuir fonte sem licença
  compatível. Preservar escolhas existentes em `.brandfy/fonts.json` e arquivos
  com hash igual.
- **Validação:** conferir licença, MIME, peso, estilo, carregamento, fallback e
  legibilidade em Português do Brasil.
- **Resumo final:** registrar famílias aprovadas, origem, licença, arquivos,
  CSS e pendências.

## Fluxo

1. Ler a personalidade da marca na estratégia ou na direção visual e filtrar as
   opções do catálogo (`tecnica`, `amigavel`, `criativa`, `elegante`,
   `editorial`, `institucional`, `artesanal`).
2. Gerar a página autônoma de visualização com o nome da marca já convertido em
   curvas:

   ```bash
   node <caminho-da-skill>/scripts/propose-fonts.mjs \
     --name "Nome da Marca" \
     --personality tecnica,institucional \
     --output .brandfy/font-options
   ```

3. Mostrar `.brandfy/font-options/index.html` à pessoa, apresentar sua
   recomendação com justificativa técnica e aguardar a escolha dela. O agente
   recomenda, nunca escolhe sozinho.
4. Após a confirmação da pessoa, gravar `.brandfy/fonts.json` e baixar os
   textos oficiais de licença em `brand/fonts/`:

   ```bash
   node <caminho-da-skill>/scripts/choose-fonts.mjs \
     --pair <id-escolhido> \
     --project .
   ```

   Quando a pessoa pedir uma família do Google Fonts fora do catálogo, usar
   `--family "Nome" --weight N --body "Nome"` com conferência automática da
   licença. Para substituir uma escolha já registrada, confirmar com a pessoa e
   passar `--force`.
5. Baixar os arquivos WOFF2 e gerar `brand/fonts/fonts.css`:

   ```bash
   node <caminho-da-skill>/scripts/download-fonts.mjs \
     --manifest .brandfy/fonts.json \
     --output brand/fonts
   ```

6. Definir escala, line-height, tracking, comprimentos de linha e usos por
   função no manual.
7. Testar acentos, números, símbolos, negrito, itálico e carregamento offline.

Quando a fonte for proprietária ou hospedada por serviço externo, gerar o CSS
de integração sem copiar o arquivo para o repositório.

## Raciocínio do especialista

Escolher tipografia pela tarefa: leitura longa, interface, título, número,
código, idioma e personalidade exigem parâmetros diferentes. Comparar cobertura
de caracteres, legibilidade, pesos úteis, métricas, performance, licença,
fallback e manutenção. A semelhança estética com uma referência não compensa
arquivo sem licença ou família que falha em acentos e telas pequenas.
