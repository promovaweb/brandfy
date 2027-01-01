# Changelog

Este arquivo registra as mudanças públicas do Brandfy. O framework, o CLI npm
e a documentação portátil compartilham a mesma versão em cada release.
Toda versão publicada também precisa ter uma seção neste arquivo, uma GitHub
Release com a tag correspondente e um pacote `@promovaweb/brandfy` no npm.

## [Unreleased]

## [1.5.3] - 2027-01-01

<!-- resumo -->
- Colaboração simplificada por issue no Brandfy, com texto pronto para o seu agente de IA abrir erros, ideias ou melhorias.
<!-- /resumo -->

### Alterado

- Adicionada a seção `## Colabore` no `README.md`, o guia para abrir issues com agente no `CONTRIBUTING.md` e os modelos de issue `erro.yml`, `ideia.yml` e `melhoria.yml`, removendo pedidos de pull request.

## [1.5.2] - 2027-01-01

### Corrigido

- Os links do guia do usuário em PDF e EPUB apontam sempre para a edição atual. Antes, a documentação oferecia a 1.4.1 e o README dos ebooks, a 1.1.0.

### Adicionado

- A validação da documentação reprova links do ebook com número de versão fixo.

## [1.5.1] - 2026-12-31

### Alterado

- O README ganha a seção "Apoio", com as empresas que apoiam a Promovaweb:
  StayCloud e Orkesio.

## [1.5.0] - 2026-12-29

### Guia da marca, peças e fontes

- O guia da marca agora sai em página web e em PDF horizontal, com as cores, as fontes e o logo do projeto (`build-guide.mjs`, na skill `brandfy-guia-pdf`). As tabelas do `BRAND.md` são atualizadas junto, sem apagar o texto existente.
- Novas peças por canal, até 27 PNGs em `brand/templates/pecas/`, com uma página para ver e baixar (`export-pieces.mjs`).
- Opções de fontes do Google Fonts para comparar com o nome da marca antes da escolha (`propose-fonts.mjs` e `choose-fonts.mjs`, na skill `brandfy-tipografia-web`).
- O nome do logo pode ser convertido em curvas e aparece igual em qualquer computador (`build-wordmark.mjs`, na skill `brandfy-logo`).
- A auditoria compara guia, peças e modelos com as escolhas da marca: cor fora da paleta, fonte trocada, logo desatualizado, contraste baixo e texto de modelo esquecido. O relatório explica como resolver cada item e aceita `--json`.
- Os modelos editáveis em SVG já chegam com as cores, as fontes e o nome da marca.
- O guia compilado do `BRAND.md` em A4 (`build-brand-guide.mjs`) passa a ser gravado em `brand/brand-document.pdf`.

### Corrigido

- A exportação do logo usa o Chrome para desenhar o SVG. Antes, os PNGs podiam sair com outra letra ou sem as linhas do símbolo.
- Os PNGs do logo do próprio Brandfy saíam com letra serifada e foram refeitos.

### Compatibilidade com agentes

- Liga cada skill de `skills/` em `.agents/skills/` e `.claude/skills/` por links relativos, para que o repositório tenha as skills no Claude Code, no Codex e no Antigravity (`agy`).
- Troca as chamadas `$skill` das skills e do `AGENTS.md` por "use a skill `<nome>`", forma que vale nos três agentes.
- O `CHROMATIC.md` gerado pelo setup aponta para a skill `brandfy-design-tokens` em `.agents/skills/` ou `.claude/skills/`, sem citar `.codex/skills`.
- `brandfy install` e `brandfy update` instalam as skills para `claude-code`, `codex`, `antigravity-cli` e `opencode` (`DEFAULT_AGENTS` em `cli/src/cli.mjs`), em vez de só `codex`. O Claude Code passa a receber as skills em `.claude/skills/` do projeto consumidor.

## [1.4.4] - 2026-11-22

- Atualiza a identidade visual do projeto e sua apresentação no README.

## [1.4.3] - 2026-11-22

- Documenta a atualização das tarefas do ClickUp para pronto após o commit e publicado após o push.

## [1.4.2] - 2026-11-14

### Corrigido

- Revisada a redação do guia do usuário em `docs/user/`, com explicações mais precisas e correções de linguagem.
- Atualizados os formatos portáteis da documentação a partir das fontes revisadas.

## [1.4.1] - 2026-11-13

### Alterado

- A publicação no npm passa a ser feita só pela máquina local; o workflow de
  release não publica mais no npm. O arquivo `.github/workflows/release.yml`,
  que só publicava o CLI, foi removido. O segredo `NPM_TOKEN` saiu do
  repositório.
- `RELEASING.md`, `CONTRIBUTING.md` e `docs/develop/contribuicao.md`
  descrevem o fluxo novo: GitHub Release manual, tarball gerado no commit da
  tag e `npm publish` local.

### Validação

- `npm test`
- `npm run ebook:verify`
- `npm run release:check`
- `npm run cli:pack`

## [1.4.0] - 2026-11-13

### Alterado

- A partir desta versão, o projeto é distribuído sob a GNU AGPL 3.0; versões
  anteriores continuam sob a licença com que foram publicadas. O `LICENSE` da
  raiz e o do pacote npm trazem o texto oficial e integral da AGPL 3.0. O
  campo `license` de `package.json`, `cli/package.json` e
  `cli/package-lock.json` passa a `AGPL-3.0-only`.
- `README.md` e `cli/README.md` ganham a seção Licença com a AGPL 3.0 e a
  ressalva sobre o nome, o logo e a marca. O `CONTRIBUTING.md` registra que
  as contribuições entram sob a mesma licença do projeto.

### Validação

- `npm test`
- `npm run ebook:verify`
- `npm run release:check`
- `npm run cli:pack`
- `markdownlint-cli2` em `README.md`, `CONTRIBUTING.md` e `cli/README.md`

## [1.3.4] - 2026-11-13

### Alterado

- `README.md` reorganizado para quem usa o Brandfy: cabeçalho com o logo do
  projeto, a assinatura da Promovaweb, badges, banner do Discord e links para
  a documentação, os planos e o changelog. O arquivo também ganhou as seções
  Feito com, Comunidade e suporte, Contribuir e Promovaweb.
- Novo `CONTRIBUTING.md` para quem contribui, com ambiente, organização do
  código, fluxo de trabalho, regras, validação, documentação, commits e
  releases.
- `.markdownlint.json` libera os elementos HTML do cabeçalho do README.

### Corrigido

- Os links do PDF e do EPUB em `docs/user/README.md` apontam para a edição
  atual do guia, o que devolve `npm test` ao verde.

### Validação

- `npm test`
- `npm run ebook:verify`
- `npm run release:check`
- `npm run cli:pack`
- `markdownlint-cli2` em `README.md` e `CONTRIBUTING.md`

## [1.3.3] - 2026-10-13

### Alterado

- `brandfy-entrevista` passa a fazer uma pergunta por vez, aguardando a
  resposta antes de formular a próxima, em vez de agrupar três a cinco
  perguntas por etapa.
- Sempre que uma pergunta aceitar alternativas identificáveis, a skill agora
  apresenta opções nomeadas, com a recomendada primeiro, mantendo espaço para
  resposta livre.

### Validação

- `npm test`

## [1.3.2] - 2026-08-30

### Corrigido

- Substitui quatro ocorrências de vocabulário proibido nas instruções das
  skills de orquestração, auditoria e identidade visual.

### Validação

- `npm test`
- `npm --prefix .. run validar:skills-prohibited`
- `quick_validate.py` nas três skills alteradas

## [1.3.1] - 2026-08-22

### Corrigido

- `README.md` da raiz volta a descrever `brandfy-design-tokens`, o mapa de
  artefatos e `BRAND.md`/`CHROMATIC.md` de acordo com a ciência de cor pelo
  círculo cromático introduzida em `1.3.0`.
- `docs/user/README.md` apontava para os arquivos do ebook na versão antiga
  (`v1.1.0`); os links agora seguem a versão publicada.

## [1.3.0] - 2026-08-22

### Adicionado

- Ciência de cor baseada no círculo cromático em `brandfy-design-tokens`:
  `references/circulo-cromatico.md` documenta os esquemas de harmonia
  (monocromática, análoga, complementar, split-complementar, tríade,
  tetrádica) e `scripts/gerar-paleta-cromatica.mjs` deriva `families.primary`
  e `families.accent` de uma cor-base e de um esquema, em vez de tons
  escolhidos manualmente.
- `generate-tokens.mjs` valida a relação angular de matiz entre `primary` e
  `accent` quando `palette.json` declara `harmony`, e gera
  `brand/color-harmony.md` com o resultado.
- `CHROMATIC.md`, novo arquivo canônico na raiz de todo projeto Brandfy: guia
  de cores com a origem da cor-base (pesquisa ou preferência declarada na
  entrevista), o esquema do círculo cromático aplicado e a decisão final.
  Criado por `brandfy-setup`, preenchido por `brandfy-identidade-visual` e
  conferido por `brandfy-auditoria`.

### Alterado

- `brandfy-identidade-visual` exige cor-base pesquisada ou declarada pelo
  responsável pela marca antes de definir a paleta, nunca escolhida por
  preferência do agente.
- `brandfy` (orquestradora) registra `CHROMATIC.md` nas fontes de verdade, no
  percurso e no gate de saída.

## [1.2.0] - 2026-08-21

### Adicionado

- Skill `brandfy-mvp` para ler `MVP.md`, preparar `BRAND.md`, registrar
  contexto normalizado e listar lacunas antes da criação dos assets.
- Skill `brandfy` como única porta de entrada conversacional para orquestrar as
  especialistas do percurso completo.
- Índice `brand/README.md` e lista de arquivos dentro do guia `BRAND.md`.

### Alterado

- O manual da marca passou a ter `BRAND.md` como fonte principal, com
  `brand/README.md` reservado à navegação dos arquivos.
- O CLI público passou a expor somente `brandfy install .`, `brandfy update` e
  `brandfy doctor`.
- O contrato de release passou a exigir a mesma versão no changelog, na
  GitHub Release e no pacote npm.

## [1.1.0] - 2026-07-30

### Adicionado

- CLI `brandfy` publicado como `@promovaweb/brandfy`.
- Instalação e atualização das skills pelo gerenciador `skills`.
- Comandos para setup, diagnóstico, PDF e auditoria da marca.
- Validação de versão única entre o framework, o CLI e a documentação.
- Kit compartilhado para compilar os manuais de marca em PDF.

### Alterado

- O guia do Brandfy passou a documentar a instalação pelo pacote npm.
- O sistema de PDF agora usa o contrato visual compartilhado da Promovaweb.

## [1.0.1] - 2026-07-30

### Adicionado

- Primeira edição portátil completa da documentação do Brandfy.
- Manual visual do próprio Brandfy e exemplos de identidade.

[1.1.0]: https://github.com/promovaweb/brandfy/compare/8889486...v1.1.0
[1.0.1]: https://github.com/promovaweb/brandfy/commit/8889486
[1.2.0]: https://github.com/promovaweb/brandfy/compare/v1.1.0...v1.2.0
