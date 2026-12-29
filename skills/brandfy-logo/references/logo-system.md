# Sistema de logo

O sistema pode conter símbolo, wordmark, assinatura principal, lockup
horizontal, lockup vertical e versão compacta. Produza variantes light, dark,
monocromática e negativa somente a partir do mesmo desenho aprovado.

O SVG mestre deve possuir `viewBox` justo, `role="img"`, `<title>`, formas
vetoriais puras, nomes previsíveis e cores compatíveis com os tokens. Evite
elementos `<text>`, filtros, máscaras frágeis, imagens raster incorporadas e
dependência de uma fonte não licenciada ou instalada na máquina.

Use `scripts/build-wordmark.mjs` para converter o nome da marca em curvas
vetoriais com kerning aplicado a partir de um arquivo TTF local (`--font`) ou
de uma família do Google Fonts (`--family` e `--weight`). Passe `--symbol` para
montar a assinatura horizontal com alinhamento proporcional e `--tracking` para
refinar o espaçamento entre letras. O script falha de propósito quando a fonte
não contém algum caractere do nome, incluindo acentos.

`assets/logo-source-example.svg` demonstra uma fonte composta somente por
formas. Ele serve para testar exportação e estrutura, não como conceito pronto
para uma marca.

Teste redução, reprodução em uma cor, impressão simples, fundo fotográfico,
favicon, avatar, cabeçalho e leitura distante. Documente área de proteção,
tamanho mínimo, alinhamento e usos incompatíveis.
