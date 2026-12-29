---
name: brandfy-templates-canais
description: Cria e exporta peças visuais padronizadas por canal digital a partir do guia da marca e mantém modelos SVG editáveis. Use para Instagram, LinkedIn, email, YouTube, apresentação e papelaria.
---

# Criar peças e templates para canais

## Protocolo operacional

- **Plano e progresso:** gerar as peças preenchidas com a marca pelo guia,
  exportar os PNGs em tamanho real, revisar com a pessoa e ajustar textos ou
  modelos editáveis quando necessário.
- **Fontes de verdade:** ler `brand/colors/palette.json`, `.brandfy/fonts.json`,
  `brand/logo/svg/`, `.brandfy/guide.json` e
  [channel-guides.md](references/channel-guides.md).
- **Escopo e idempotência:** gerar as exportações em `brand/templates/pecas/` e
  copiar modelos SVG editáveis para `brand/templates/` sem sobrescrever
  arquivos que a pessoa já alterou.
- **Validação:** conferir tamanho real em pixels, contraste, zona segura,
  versão correta do logo para o fundo, tipografia da marca e leitura no celular.
- **Resumo final:** registrar peças geradas, canais cobertos, modelos editáveis
  e ajustes combinados com a pessoa.

## Fluxo padrão (peças pelo guia)

1. Confirmar que `palette.json`, `fonts.json`, `brand/logo/svg/` e `guide.json`
   estão preenchidos. Quando a marca precisar de textos específicos para as
   peças, ajustar o campo opcional `pieces` em `.brandfy/guide.json` (sem
   inventar números, preços, prazos, promoções ou depoimentos).
2. Gerar ou atualizar o guia da marca com as peças de exemplo já preenchidas
   usando a skill `brandfy-guia-pdf` (`build-guide.mjs --project .`).
3. Exportar os PNGs no tamanho real de cada canal em `brand/templates/pecas/`
   (com `pecas.json` e `index.html` para visualizar e baixar):

   ```bash
   node <caminho-da-skill-guia>/scripts/export-pieces.mjs \
     --project . \
     --only posts,stories
   ```

   Omitir `--only` exporta todos os canais (posts, carrossel, stories, capas de
   vídeo, slides de apresentação, email, cartão, papelaria, site, aplicativo e
   avatar).
4. **Mostrar as peças à pessoa** (no guia web, no PDF e nos PNGs) e ajustar
   textos, cores ou proporções na fonte única antes de aprovar.

## Modelos SVG editáveis (opcional)

Quando a equipe precisar editar peças manualmente em ferramenta vetorial,
copie os modelos SVG já preenchidos com as cores, as fontes e o nome da marca:

```bash
node <caminho-da-skill>/scripts/install-templates.mjs \
  --project . \
  --output brand/templates
```

O instalador preserva qualquer arquivo que a pessoa já modificou em
`brand/templates/`. Use `--force` apenas com autorização explícita para repor
os modelos originais.

## Raciocínio do especialista

Tratar cada peça como prova prática do sistema da marca. Fixar o que protege
reconhecimento, contraste e versão correta do logo; ajustar textos na fonte
única para evitar peças genéricas ou desalinhadas. Testar títulos curtos e
longos, ausência de símbolo e leitura no celular antes de entregar.
