# Guia de webfonts

Escolha famílias que cubram o idioma, os números, os símbolos e os estilos
necessários. Registre nome, autoria, origem, licença, função e fallbacks.

O catálogo `assets/google-fonts.json` reúne pares curados do Google Fonts com
licença SIL Open Font License 1.1, organizados por personalidade da marca. Use
`scripts/propose-fonts.mjs` para gerar `.brandfy/font-options/index.html` com o
nome da marca convertido em curvas e o parágrafo de leitura em cada fonte de
texto, sem depender de rede externa ao abrir o arquivo.

Depois que a pessoa escolher o par, execute `scripts/choose-fonts.mjs` para
preencher `.brandfy/fonts.json` com URLs WOFF2 diretas, subconjuntos `latin` e
`latin-ext`, `unicodeRange`, licença e hash `sha256`, preservando papéis
adicionais como `interface` ou `mono`. O script também baixa o texto oficial de
licença para `brand/fonts/`. Em seguida, `scripts/download-fonts.mjs` baixa os
arquivos WOFF2, confere os hashes e gera `brand/fonts/fonts.css` com
`@font-face` e `font-display: swap`.

Para consultar o Google Fonts na rede, envie apenas o nome da família e o peso,
nunca o nome da marca. Evite baixar pesos que não aparecem no sistema.

Arquivos de fonte só podem entrar no repositório quando a licença permitir
redistribuição e hospedagem própria. Guarde a licença ao lado das fontes ou
vincule o texto oficial. Fontes proprietárias permanecem no serviço autorizado
ou no ambiente licenciado.

Teste acentos do Português do Brasil, algarismos, moeda, pontuação, negrito,
itálico, fallback, carregamento lento e ausência da webfont.
