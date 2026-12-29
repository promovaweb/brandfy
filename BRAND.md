# Marca Brandfy

A Brandfy transforma estratégia de marca em artefatos reproduzíveis por
pessoas e agentes. Sua identidade combina o petróleo e o turquesa da
Promovaweb com coral rosado, uma variação que representa expressão e criação.

## Conceito visual

O símbolo é um B em negrito desenhado em vetor. A curva inferior é coral. Uma alça turquesa se liga ao ponto de ancoragem e mostra como o designer ajusta a curva.

![Ícone principal da Brandfy](brand/logo/icon.svg)

## Paleta essencial

| Papel | Light mode | Dark mode |
| --- | --- | --- |
| Fundo | `#F2F8F9` | `#000A0E` |
| Superfície | `#FFFFFF` | `#001117` |
| Texto | `#00161E` | `#ECFDFB` |
| Texto secundário | `#2D4C58` | `#B2C6CE` |
| Acento | `#9F1E41` | `#FDA4B7` |
| Foco | `#15626A` | `#5EEDE1` |

Petróleo e turquesa formam a base institucional. Coral rosado identifica
criação, curadoria e escolhas próprias da Brandfy.

## Arquivos oficiais

| Arquivo | Uso |
| --- | --- |
| `brand/logo/svg/icon.svg` | ícone principal com placa petróleo |
| `brand/logo/svg/icon-light.svg` | ícone transparente sobre fundo claro |
| `brand/logo/svg/icon-dark.svg` | ícone transparente sobre fundo escuro |
| `brand/logo/svg/logo-light.svg` | assinatura horizontal sobre fundo claro |
| `brand/logo/svg/logo-dark.svg` | assinatura horizontal sobre fundo escuro |
| `brand/logo/icon.png` | fallback raster de 512 × 512 px |

Use `icon-light.svg` no tema claro e `icon-dark.svg` no tema escuro. Preserve
proporção, cores e área livre mínima equivalente a 12,5% da largura do ícone.
O tamanho mínimo é 24 px para o ícone e 120 px para a assinatura horizontal.
Os arquivos SVG diretamente em `brand/logo/` são atalhos de compatibilidade. As
exportações auditáveis ficam em `brand/logo/svg/`, `brand/logo/png/` e
`brand/manifest.json`.

## Sistema digital

- `brand/colors/palette.json`: fonte editável da paleta;
- `brand/tokens.json`: tokens agnósticos;
- `brand/global.css`: webfontes, variáveis CSS e troca automática de tema;
- `brand/tailwind-theme.js`: extensão de tema para Tailwind CSS;
- `brand/accessibility.md`: relatório de contraste;
- `brand/typography/README.md`: hierarquia e regras tipográficas;
- `brand/templates/pecas/`: peças prontas em PNG para cada canal;
- `brand/templates/`: modelos editáveis em SVG.

Para CSS, importe apenas `brand/global.css`. Para Tailwind, espalhe o objeto
exportado por `brand/tailwind-theme.js` em `theme.extend`.

## Templates de canais

O diretório `brand/templates/` contém:

- capa e página interna de carrossel para Instagram;
- arte quadrada para post no LinkedIn;
- cabeçalho horizontal para email;
- thumbnail e banner de canal para YouTube;
- a pasta `pecas/`, com 27 peças prontas em PNG e uma página para ver e baixar.

As zonas seguras, os limites de texto e o fluxo para agentes estão em
`brand/templates/README.md`.

## Estratégia e voz

Missão, visão, valores, posicionamento e promessa estão em
`brand/strategy.md`. A voz, os tons, o vocabulário e os exemplos estão em
`brand/voice.md`.

## Tipografia e acessibilidade

O guia de tipografia está em `brand/typography/README.md`. O relatório de
acessibilidade e os contrastes calculados estão em `brand/accessibility.md`.

## Governança

Toda alteração em paleta deve partir de `brand/colors/palette.json` e
recompilar os tokens. Toda alteração de logo deve atualizar os SVGs, PNGs,
templates e `brand/manifest.json`. Depois, recompile `brand/brand-guide.pdf` e
execute a auditoria.

O guia da marca sai em `brand/guide/index.html` e em `brand/brand-guide.pdf`.
Os dois usam as cores de `brand/colors/palette.json`, as fontes de
`.brandfy/fonts.json`, os logos de `brand/logo/svg/` e os textos de
`.brandfy/guide.json`. Para mudar o guia, altere esses arquivos e gere de novo.

O kit em `brand/pdf/` continua disponível para documentos longos em A4.

Este `brand/brand-guide.pdf` documenta a identidade do próprio Brandfy e
demonstra a saída criada pela skill em um projeto consumidor. O guia de uso do
produto é outro artefato, compilado de `docs/user/` e publicado em `ebooks/`.

## Regras para agentes

1. Use somente os arquivos desta pasta como fonte de marca.
2. Escolha a variante do logo pelo fundo, nunca com filtros CSS.
3. Use tokens semânticos; não copie valores hexadecimais para componentes.
4. Coral indica criação ou destaque. Turquesa mantém o parentesco institucional.
5. Não aplique gradiente, sombra, rotação, distorção ou novo contorno ao logo.
6. Toda nova aplicação deve preservar contraste WCAG AA e ser registrada no
   `BRAND.md`.

## Dados do guia

### Cores principais

<!-- brandfy:guide:cores:start -->
| Cor | Hex | RGB | Uso |
| --- | --- | --- | --- |
| Petróleo | `#00161E` | 0, 22, 30 | Fundo institucional e texto |
| Coral goiaba | `#FC5C7A` | 252, 92, 122 | Criação e destaque |
| Turquesa | `#2AD5BE` | 42, 213, 190 | Parentesco com a Promovaweb |
| Névoa | `#F2F8F9` | 242, 248, 249 | Superfície clara |
| Coral profundo | `#9F1E41` | 159, 30, 65 | Texto de destaque em fundo claro |
<!-- brandfy:guide:cores:end -->

### Fontes

<!-- brandfy:guide:fontes:start -->
| Papel | Família | Pesos | Licença |
| --- | --- | --- | --- |
| Títulos | Manrope | 500, 700, 800 | SIL Open Font License 1.1 |
| Texto | Inter | 400, 500, 700 | SIL Open Font License 1.1 |
<!-- brandfy:guide:fontes:end -->

### Logos

<!-- brandfy:guide:logos:start -->
| Variante | Arquivo |
| --- | --- |
| Ícone com placa | `brand/logo/svg/icon.svg` |
| Ícone para fundo claro | `brand/logo/svg/icon-light.svg` |
| Ícone para fundo escuro | `brand/logo/svg/icon-dark.svg` |
| Logo para fundo claro | `brand/logo/svg/logo-light.svg` |
| Logo para fundo escuro | `brand/logo/svg/logo-dark.svg` |
<!-- brandfy:guide:logos:end -->

### Arquivos do guia

<!-- brandfy:guide:arquivos:start -->
| Para usar em | Formato | Arquivo |
| --- | --- | --- |
| Guia navegável | HTML | `brand/guide/index.html` |
| Guia em PDF | PDF | `brand/brand-guide.pdf` |
| Site e aplicativo | SVG | `brand/guide/arquivos/logo-claro.svg` |
| Fundo escuro | SVG | `brand/guide/arquivos/logo-escuro.svg` |
| Avatar e favicon | SVG | `brand/guide/arquivos/icone.svg` |
| Cores para sistemas | JSON | `brand/guide/arquivos/cores.json` |
<!-- brandfy:guide:arquivos:end -->
