---
name: brandfy-aplicacoes
description: Cria e documenta aplicações digitais, sociais, impressas e institucionais. Use depois da aprovação do sistema verbal e visual.
---

# Criar aplicações da marca

## Protocolo operacional

- **Plano e progresso:** planejar canais prioritários, templates, exportações e
  inspeção.
- **Fontes de verdade:** ler o manual, os ativos finais e
  [applications.md](references/applications.md).
- **Escopo e idempotência:** criar somente peças ligadas ao uso previsto e
  preservar templates aprovados.
- **Validação:** conferir dimensões, sangria, contraste, zona segura, texto
  alternativo e legibilidade no tamanho final.
- **Resumo final:** registrar arquivos, canais cobertos e aplicações futuras.

## Cobertura

Selecionar aplicações a partir do uso da marca. O catálogo pode incluir:

- avatar, capa, imagem Open Graph, thumbnail e templates sociais;
- favicon, ícones de aplicativo e splash screen;
- cabeçalho de website, email, newsletter e assinatura de email;
- apresentação, proposta, documento, papel timbrado e cartão;
- embalagem, etiqueta, uniforme, sinalização e material de evento;
- tratamento de fotografia, recorte institucional e guia de enquadramento;
- co-branding, patrocínio, submarcas, selo e parceria;
- regras de motion para entrada, saída e redução do logo.

## Caminho padrão

1. Gerar as peças de exemplo preenchidas com a marca pelo guia (`brandfy-guia-pdf`),
   exportar os PNGs no tamanho real em `brand/templates/pecas/` com
   `export-pieces.mjs` e abrir a galeria local para conferir cada canal.
2. Mostrar as peças à pessoa para validar textos, contraste, versão do logo e
   leitura antes de criar variações novas.
3. Quando a equipe precisar de arquivos vetoriais para edição manual, usar a
   skill `brandfy-templates-canais` para copiar os modelos SVG já preenchidos
   com a marca para `brand/templates/`, preservando arquivos já alterados.

Salve a fonte editável em `brand/templates/` e a exportação no diretório do
canal. Abra a peça no tamanho final para conferir texto, zona segura e logo,
porque uma composição legível no editor pode falhar no feed móvel ou na
impressão. Use a skill `brandfy-templates-canais` para os modelos de Instagram,
LinkedIn, email e YouTube.

## Raciocínio do especialista

Projetar a aplicação a partir da tarefa, do público e do ambiente de consumo.
Definir conteúdo obrigatório, hierarquia, restrição técnica, acessibilidade e
resultado esperado antes de compor. A peça deve demonstrar o sistema sem
transformar todos os canais na mesma composição redimensionada.
