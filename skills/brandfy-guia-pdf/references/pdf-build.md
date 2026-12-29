# Geração do guia da marca (web e PDF)

## Caminho padrão: `build-guide.mjs`

O gerador padrão lê quatro fontes únicas do projeto:

| Assunto | Fonte |
| --- | --- |
| Cores | `brand/colors/palette.json` |
| Fontes | `.brandfy/fonts.json` e arquivos locais em `brand/fonts/` |
| Logos | `brand/logo/svg/` (`icon`, `icon-light`, `icon-dark`, `logo-light`, `logo-dark`) |
| Textos e regras | `.brandfy/guide.json` (`assets/guide.schema.json`) |

A partir dessas fontes, `scripts/build-guide.mjs` gera:

- `brand/guide/index.html` com `brand/guide/fontes/` e `brand/guide/arquivos/`;
- `brand/brand-guide.pdf` em formato 16:9 (1600 × 900 px) usando Chrome ou
  Chromium instalado na máquina (`--headless --print-to-pdf`);
- blocos gerados em `BRAND.md` delimitados por
  `<!-- brandfy:guide:<bloco>:start -->` e `<!-- brandfy:guide:<bloco>:end -->`.

### Descoberta do navegador

O gerador procura o navegador nesta ordem:

1. variável de ambiente `BRANDFY_CHROME`;
2. `PATH` (`google-chrome`, `google-chrome-stable`, `chromium`, `chromium-browser`, `chrome`);
3. caminhos padrão de Linux, macOS e Windows;
4. cache local do Playwright (`~/.cache/ms-playwright`, `~/Library/Caches/ms-playwright`
   ou `%LOCALAPPDATA%\ms-playwright`).

Sem navegador disponível, o script mantém `brand/guide/index.html` pronto,
informa como instalar o Chrome ou Chromium e retorna código de saída `2`.

### Pendências e modo rascunho

Campos vazios ou textos como `Pendente`, `TODO`, `A definir` e textos de
exemplo impedem a geração final e listam exatamente o campo e o arquivo a
preencher. Use `--draft` para gerar uma prévia com o selo "Rascunho" visível
em todas as páginas.

### Revisão antes da aprovação

Sempre mostre `brand/guide/index.html` e `brand/brand-guide.pdf` à pessoa antes
de considerar o guia aprovado. Confira texto selecionável, fontes embutidas,
contraste, ausência de cortes no PDF e ausência de rolagem horizontal em telas
de 360 px a 1920 px.

## Documento complementar em A4: `build-brand-guide.mjs`

Para gerar a edição textual em A4 a partir de `BRAND.md`, use
`scripts/build-brand-guide.mjs`, que requer `pandoc` e `weasyprint` no `PATH`.
O arquivo padrão gerado é `brand/brand-document.pdf`, preservando
`brand/brand-guide.pdf`. O kit distribuído fica em `assets/pdf-design-system/`
e é copiado para `brand/pdf/` com `--install-assets` sem sobrescrever
personalizações locais.
