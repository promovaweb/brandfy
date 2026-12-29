---
name: brandfy-guia-pdf
description: Gera o guia da marca em página web e PDF 16:9 a partir das fontes únicas da marca e mantém BRAND.md sincronizado. Use para criar ou atualizar o guia após alterações no manual, paleta, fontes ou logos.
---

# Gerar o guia da marca em web e PDF

## Protocolo operacional

- **Plano e progresso:** conferir fontes únicas, pendências, geração web e PDF,
  sincronização de `BRAND.md` e revisão visual com a pessoa.
- **Fontes de verdade:** ler `brand/colors/palette.json`, `.brandfy/fonts.json`
  (com arquivos locais em `brand/fonts/`), `brand/logo/svg/`, `.brandfy/guide.json`,
  `BRAND.md` e [pdf-build.md](references/pdf-build.md).
- **Escopo e idempotência:** gerar `brand/guide/index.html`, `brand/brand-guide.pdf`
  e atualizar somente os blocos marcados de `BRAND.md`, preservando todo o texto
  autoral da pessoa.
- **Validação:** abrir a página web e o PDF gerado, conferir contraste, cortes,
  fontes, logos, arquivos para download e apresentar ambos à pessoa antes de
  dar o guia por aprovado.
- **Resumo final:** informar páginas geradas, arquivos de saída, avisos de
  `BRAND.md` e eventuais pendências.

## Fluxo padrão (web e PDF 16:9)

1. Confirmar que cada assunto tem uma única fonte preenchida:
   - cores em `brand/colors/palette.json`;
   - fontes em `.brandfy/fonts.json` e arquivos locais em `brand/fonts/`;
   - logos em `brand/logo/svg/` (`icon`, `icon-light`, `icon-dark`, `logo-light`,
     `logo-dark`);
   - textos e regras em `.brandfy/guide.json`, seguindo o esquema em
     `assets/guide.schema.json` e o modelo `assets/guide.example.json` (sem
     repetir hex, nome de fonte ou caminho de logo).
2. Gerar o guia web, o PDF 16:9 e os blocos sincronizados em `BRAND.md`:

   ```bash
   node <caminho-da-skill>/scripts/build-guide.mjs --project .
   ```

   Opções úteis:
   - `--draft`: gera o guia mesmo com pendências, exibindo o selo "Rascunho" em
     cada página;
   - `--no-pdf`: gera apenas a versão web (`brand/guide/index.html`) e atualiza
     `BRAND.md`, sem acionar o navegador.
3. O gerador produz:
   - `brand/guide/index.html`, com `fontes/` e `arquivos/` ao lado, pronto para
     abrir por `file://` sem requisições externas, com cópia de cor ao clicar e
     download dos logos e de `cores.json`;
   - `brand/brand-guide.pdf`, em páginas horizontais 16:9 com texto selecionável
     e fontes da marca embutidas, via Chrome ou Chromium local (`--headless --print-to-pdf`);
   - blocos de cores, fontes, logos e arquivos sincronizados em `BRAND.md` entre
     `<!-- brandfy:guide:<bloco>:start -->` e `<!-- brandfy:guide:<bloco>:end -->`.
4. Para exportar cada peça de exemplo em PNG no tamanho real do canal
   (`brand/templates/pecas/`, com `pecas.json` e `index.html`):

   ```bash
   node <caminho-da-skill>/scripts/export-pieces.mjs --project . [--only posts,stories]
   ```

5. Quando nenhum Chrome ou Chromium for encontrado, os comandos mantêm o que
   não depende do navegador, informam como instalar ou definir `BRANDFY_CHROME`
   e encerram com código `2`.
6. **Revisão obrigatória com a pessoa:** abrir `brand/guide/index.html`,
   `brand/brand-guide.pdf` e `brand/templates/pecas/index.html`, conferir todas
   as páginas quanto a cortes, espaçamento, contraste, proporção do logo e
   textos, e **mostrar a página web, o PDF e as peças à pessoa antes de dar o
   guia por aprovado**.

## Documento em texto (opcional, Pandoc e WeasyPrint)

Quando a pessoa quiser também a edição corrida em A4 a partir de `BRAND.md`,
use o compilador complementar:

```bash
node <caminho-da-skill>/scripts/build-brand-guide.mjs \
  --project . \
  --input BRAND.md \
  --output brand/brand-document.pdf \
  --brand-name "Nome da marca"
```

A saída padrão é `brand/brand-document.pdf` para nunca sobrescrever o guia
principal em `brand/brand-guide.pdf`.

## Raciocínio do especialista

Tratar o guia como a vitrine oficial da marca para quem vai aplicá-la no dia a
dia. Avaliar legibilidade, contraste real entre fundo e texto, equilíbrio visual
entre páginas, fidelidade do logo e clareza dos arquivos para download. Quando
algo sair apertado, cortado ou fora de tom, corrija a fonte única (`palette.json`,
`fonts.json`, logos ou `guide.json`) e regenere o guia sem editar o PDF à mão.
