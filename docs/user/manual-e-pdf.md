# Manual e PDF da marca

## O manual editável

`brandfy-manual` consolida as definições confirmadas em `BRAND.md` e atualiza
`brand/README.md` como índice. O manual reúne a estratégia, o posicionamento e
a voz, a direção visual e as aplicações, além da governança, das lacunas e da
relação dos arquivos.

`BRAND.md` é a fonte editorial: corrija o texto nele, não no PDF. O índice
também não deve repetir o manual inteiro.

## O guia da marca

Quando o logo, as cores, as fontes e os textos estiverem prontos, `$brandfy`
chama `brandfy-guia-pdf`, que gera o guia com as cores e as fontes da sua
marca. Ele sai em dois formatos, a partir dos mesmos dados:

- **Página web**, em `brand/guide/index.html`: abre no navegador, copia o
  código da cor com um clique e baixa os arquivos do logo.
- **PDF**, em `brand/brand-guide.pdf`: páginas horizontais para apresentar,
  imprimir ou enviar por email.

![Guia web da marca Brandfy aberto no computador](imagens/guia-web.png)

O PDF mostra uma ideia por página, com logo, cores, tipografia, voz e exemplos
de uso.

![Nove páginas do guia em PDF da marca Brandfy](imagens/guia-pdf.png)

A página web também funciona no celular.

![Três telas do guia web da marca Brandfy no celular](imagens/guia-celular.png)

As cores, as fontes e os logos listados em `BRAND.md` são atualizados junto,
sem apagar o texto que você escreveu. Para gerar o PDF, o computador precisa ter
o Chrome ou o Chromium instalado.

Se faltar alguma informação, o Brandfy lista os campos pendentes e não gera o
guia. Você pode pedir um rascunho, que sai identificado em todas as páginas.

## O que conferir na leitura

Abra a página e o PDF e confira:

- nome, promessa, missão, visão e valores;
- logo em fundo claro, em fundo escuro e no tamanho mínimo;
- nome e uso de cada cor;
- fontes, com acentos e números;
- exemplos de voz;
- arquivos para baixar.

Para corrigir, peça a mudança ao agente e gere o guia de novo. Não edite o PDF.

O PDF do Brandfy em `ebooks/` é outro produto: ele contém somente o guia do
usuário do framework. `brand/brand-guide.pdf` é o guia da sua
marca.
