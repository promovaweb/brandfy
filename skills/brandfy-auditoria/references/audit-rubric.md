# Rubrica de auditoria da marca

## Cadeia de conferência

Audite cada tema na sequência:

`escolha registrada → arquivo fonte → exportação → aplicação → documentação`

Uma cor aprovada pode divergir no CSS; um SVG correto pode gerar PNG com
margem errada; uma regra correta pode ser aplicada com a variante
inadequada. A presença dos arquivos não comprova concordância.

## O que o script confere

O script `scripts/audit-brand.mjs` lê o projeto e compara as peças com as
escolhas guardadas. Ele confere:

- presença e tamanho dos arquivos obrigatórios em `brand/`, variante
  light e dark do logo, dimensão dos PNGs pelo cabeçalho do arquivo e
  hashes do manifesto;
- campos por preencher em `.brandfy/guide.json`, `.brandfy/fonts.json` e
  `BRAND.md`: texto "Pendente", campo vazio e marcador de modelo
  (`{{...}}`, `FOTO_OU_OBJETO`, `ÍCONE OU FOTO`, "lorem ipsum"), sempre
  com o arquivo e o campo;
- texto de modelo esquecido nos SVGs e HTMLs de `brand/templates/`, em
  `brand/guide/index.html` e no `BRAND.md`. Os contatos de exemplo ("Seu
  nome", "seuemail@suaempresa.com", "suaempresa.com") são aviso. Nas peças
  do guia eles viram um aviso só, porque as peças usam esses contatos de
  propósito até a pessoa trocar;
- guia desatualizado: cor resolvida de `.brandfy/guide.json`, fonte de
  `.brandfy/fonts.json` ou cor do logo atual que não aparece no guia web.
  A comparação é pelo conteúdo. Arquivo de origem mais novo que o guia ou
  que as peças é aviso, porque um clone do Git muda as datas;
- cor fora da paleta nos SVGs de `brand/templates/` e nos blocos de cores
  de `BRAND.md`. Passam preto, branco, `currentColor`, transparência, os
  tons das famílias da paleta, as cores dos temas claro e escuro e as
  cores que estão dentro do logo;
- fonte fora da escolha nos SVGs de `brand/templates/`, em
  `brand/global.css` e em `brand/tokens.json`. As fontes reserva do
  sistema passam. Arquivo de fonte ou arquivo de licença que falta em
  `brand/fonts/` é item para corrigir antes de publicar;
- logo com `<text>` vivo, `<script>`, imagem embutida ou endereço
  externo, e as versões clara e escura com o mesmo conteúdo;
- contraste dos pares que a paleta registra (`text` e `textMuted` sobre
  `background` e `surface`, nos temas claro e escuro) abaixo de 4,5 para
  1, com a conta e as duas cores. O script não cria pares que a paleta não
  registra;
- projeto antigo sem `.brandfy/guide.json`: um aviso único, "Guia web
  ainda não gerado", com o comando que gera o guia. JSON com erro de
  escrita vira item que nomeia o arquivo, e a auditoria segue.

O relatório fica em `.brandfy/audit.md` e abre com "Pronta para
publicar", "Pronta, com avisos" ou "Precisa de correção". As seções, em
ordem: o que corrigir antes de publicar, avisos, o que está certo e o que
só uma pessoa pode conferir. Cada item diz o que está errado, em qual
arquivo e como resolver, em uma ou duas frases. A opção `--json` entrega o
mesmo resultado para outros programas. O código de saída é 1 quando há
item para corrigir e 0 quando não há.

## Estratégia e linguagem

Missão, visão, valores, posicionamento, personalidade, voz e slogan
precisam concordar com exemplos reais e com o uso observado.

## Visual

Confira originalidade indicativa, proporção, variantes, redução,
monocromia, área de proteção, cor, tipografia, fotografia, iconografia,
composição e motion.

## Implementação

Confira SVG, PNG, favicon, manifesto, hashes, CSS, JSON, Tailwind,
webfonts, templates e PDF. Abra amostras reais em vez de aprovar somente
pela presença do arquivo.

## Acesso e responsabilidade

Teste contraste, foco, estados, texto alternativo, legibilidade e
comunicação sem dependência exclusiva de cor. Confirme licenças, autoria,
consentimentos e pesquisas indicativas do nome. Encaminhe questões
jurídicas a profissional qualificado.

## Classificação dos achados

| Classe | Condição | Ação |
| --- | --- | --- |
| Impeditivo | Possível conflito jurídico, perda de integridade, inacessibilidade crítica ou arquivo final incorreto | Interromper publicação |
| Correção | Divergência que afeta consistência ou uso frequente | Corrigir antes da entrega |
| Melhoria | O sistema funciona, mas possui fragilidade ou cobertura incompleta | Planejar revisão |
| Observação | Contexto que não exige mudança imediata | Registrar para governança |

Para priorizar, combine impacto, probabilidade, alcance e reversibilidade.
Não use apenas quantidade de achados.

## O que só uma pessoa confere

O script não abre peça, não julga desenho e não lê intenção. Fica para a
pessoa ou para o agente que acompanha a auditoria:

- abrir guia web, PDF e uma peça de cada canal, conferindo cortes,
  espaçamento, proporção do logo e hierarquia dos textos;
- testar o logo no menor tamanho, em fundo colorido e em uma cor só;
- trocar os contatos de exemplo das peças pelos contatos da marca e
  reler os textos em voz alta;
- confirmar autoria, licença e consentimento de fotos, fontes e
  ilustrações, e a pesquisa indicativa do nome;
- conferir impressão, foco visível e leitura sem depender só da cor.

## Amostragem

Abra pelo menos:

- todas as variantes mestres do logo;
- o menor e o maior PNG de cada função;
- uma tela light e uma dark;
- uma peça de cada canal prioritário;
- uma página com texto longo e uma com interface;
- o manual Markdown e o PDF;
- licenças e consentimentos vinculados a ativos usados.

## Resultado

O relatório precisa indicar o arquivo, a regra afetada, a classe do
achado e a forma de conferir de novo. Um item só fecha quando o arquivo ou
a aplicação corrigida for aberto novamente.
