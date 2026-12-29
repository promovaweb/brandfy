/**
 * Definição das peças de exemplo por canal em HTML e CSS (unidades cqw).
 *
 * A mesma definição alimenta o guia web, o PDF 16:9 e a exportação em PNG
 * no tamanho real de cada canal.
 */

import { contrastRatio, relativeLuminance } from "../color.mjs";
import {
  deriveAuxColors,
  derivePieceCopy,
  ensureDistinctBg,
  mutedOn,
  renderLogoForSlot,
  renderMonogramBadge,
  renderSymbolForBg,
  textOn,
  titleSizeCqw,
} from "./helpers.mjs";

/**
 * Mapeia o nome de classe da seção para a cor hexadecimal de fundo.
 *
 * @param {string} surfaceClass Classe da seção.
 * @param {object} theme Tema derivado.
 * @returns {string}
 */
function sectionSurfaceHex(surfaceClass, theme) {
  switch (surfaceClass) {
    case "escuro":
      return theme.darkSurface;
    case "suave":
      return theme.soft;
    case "acento":
      return theme.accentSurface;
    case "secundaria":
      return theme.secondarySurface;
    default:
      return theme.paper;
  }
}

/**
 * Cria o HTML interno da peça com a razão de aspecto e fundo garantido.
 *
 * @param {object} piece Metadados e conteúdo da peça.
 * @param {{ outline?: boolean }} [options]
 * @returns {string}
 */
export function renderPieceBox(piece, { outline = false } = {}) {
  const outlineClass = outline ? " peca-borda" : "";
  return `<div class="peca${outlineClass}" style="--w:${piece.width};--h:${piece.height};background:${piece.bg};color:${piece.fg}" data-piece-bg="${piece.bg}" data-piece-fg="${piece.fg}"><div class="peca-in peca-${piece.layout}">${piece.innerHtml}</div></div>`;
}

/**
 * Formata o contêiner do logo no rodapé/topo da peça aplicando a regra de logo
 * longo (> 6:1 amplia até 80% ou troca só para o símbolo se ficar abaixo de 2,4%).
 *
 * @param {string} baseClass Classe CSS base do contêiner de logo.
 * @param {{ html: string, isLong: boolean, fellBackToSymbol: boolean }} slot Resultado de renderLogoForSlot().
 * @returns {string}
 */
function wrapLogoSlot(baseClass, slot) {
  const mod = slot.fellBackToSymbol
    ? " p-logo-so-simb"
    : slot.isLong
      ? " p-logo-longo"
      : "";
  return `<div class="${baseClass}${mod}" data-logo-mode="${slot.fellBackToSymbol ? "symbol" : slot.isLong ? "long" : "normal"}">${slot.html}</div>`;
}

/**
 * Constrói todas as seções de peças (entre "Tom por situação" e "Arquivos")
 * e a lista plana de peças exportáveis em PNG.
 *
 * @param {{
 *   data: object,
 *   theme: object,
 *   inlineSvg: Function,
 *   escapeHtml: Function,
 * }} context Contexto compartilhado com pages.mjs e export-pieces.mjs.
 * @returns {{ sections: Array<object>, pieces: Array<object> }}
 */
export function buildPiecesCatalog(context) {
  const { data, theme, inlineSvg, escapeHtml } = context;
  const copy = derivePieceCopy(data);
  const aux = deriveAuxColors(data, theme);

  const pieces = [];
  const register = (item) => {
    pieces.push(item);
    return item;
  };

  const makeRowSection = ({
    id,
    navLabel,
    footerTitle,
    heading,
    surfaceClass,
    rowHeight,
    items,
  }) => {
    const mw = Math.round(
      rowHeight * items.reduce((acc, item) => acc + item.width / item.height, 0) +
        32 * (items.length - 1),
    );

    const sectionBg = sectionSurfaceHex(surfaceClass, theme);
    const figuresHtml = items
      .map((item) => {
        const ratio = item.width / item.height;
        const orient = ratio < 1.1 ? "alta" : "larga";
        const needsOutline = contrastRatio(item.bg, sectionBg) < 1.25;
        const box = renderPieceBox(item, { outline: needsOutline });
        const dimLabel = `${item.width} × ${item.height} px`;
        return `<figure class="peca-fig ${orient}" style="flex:${ratio.toFixed(4)} 1 0"><button type="button" class="peca-gatilho" data-peca-id="${escapeHtml(item.id)}" data-peca-titulo="${escapeHtml(item.title)}" data-peca-canal="${escapeHtml(item.channelLabel)}" data-peca-dim="${escapeHtml(dimLabel)}" aria-label="${escapeHtml(`Ampliar ${item.title} (${item.channelLabel})`)}">${box}</button><figcaption>${escapeHtml(item.title)}</figcaption></figure>`;
      })
      .join("");

    return {
      id,
      navLabel,
      footerTitle,
      className: `${surfaceClass} exemplos`,
      html: `<h2>${escapeHtml(heading)}</h2><div class="fila" style="--mw:${mw}px">${figuresHtml}</div>`,
    };
  };

  // ---------------------------------------------------------------------------
  // 1. Posts (4) — 1080 x 1350
  // ---------------------------------------------------------------------------
  const postsSurface = "suave";
  const postsSectionBg = sectionSurfaceHex(postsSurface, theme);

  const post1Bg = ensureDistinctBg(theme.accentSurface, postsSectionBg, theme);
  const post1Fg = textOn(post1Bg, theme);
  const post1 = register({
    id: "post-simbolo-destaque",
    channel: "posts",
    channelLabel: "Posts",
    fileName: "post-simbolo-destaque.png",
    title: "Símbolo em destaque",
    usage: "Para destacar o símbolo no feed",
    width: 1080,
    height: 1350,
    bg: post1Bg,
    fg: post1Fg,
    layout: "post-destaque",
    innerHtml: `<div class="p-topo"><p class="p-tit" style="font-size:${titleSizeCqw(copy.headline, 9.6, { maxWidthCqw: 83, maxHeightCqw: 48, minCqw: 6.0 })}">${escapeHtml(copy.headline)}</p></div><div class="p-simb-g">${renderSymbolForBg({ bg: post1Bg, data, theme, inlineSvg, tag: "post1_sym" })}</div>`,
  });

  const post2Bg = ensureDistinctBg(theme.darkSurface, postsSectionBg, theme);
  const post2Fg = textOn(post2Bg, theme);
  const post2Logo = renderLogoForSlot({
    bg: post2Bg,
    data,
    theme,
    inlineSvg,
    escapeHtml,
    tag: "post2_logo",
    slotMaxWidthCqw: 56,
  });
  const post2 = register({
    id: "post-frase-grande",
    channel: "posts",
    channelLabel: "Posts",
    fileName: "post-frase-grande.png",
    title: "Frase grande",
    usage: "Para uma frase forte no feed",
    width: 1080,
    height: 1350,
    bg: post2Bg,
    fg: post2Fg,
    layout: "post-frase",
    innerHtml: `<div class="p-topo"><p class="p-tit" style="font-size:${titleSizeCqw(copy.bigStatement, 13.9, { maxWidthCqw: 83, maxHeightCqw: 84, minCqw: 6.8 })}">${escapeHtml(copy.bigStatement)}</p></div>${wrapLogoSlot("p-rodape-logo", post2Logo)}`,
  });

  const post3Bg = ensureDistinctBg(theme.paper, postsSectionBg, theme);
  const post3Fg = textOn(post3Bg, theme);
  const post3Logo = renderLogoForSlot({
    bg: post3Bg,
    data,
    theme,
    inlineSvg,
    escapeHtml,
    tag: "post3_logo",
    slotMaxWidthCqw: 56,
  });
  const post3 = register({
    id: "post-faixas-de-cor",
    channel: "posts",
    channelLabel: "Posts",
    fileName: "post-faixas-de-cor.png",
    title: "Faixas de cor",
    usage: "Para mostrar as faixas com as cores da marca",
    width: 1080,
    height: 1350,
    bg: post3Bg,
    fg: post3Fg,
    layout: "post-faixas",
    innerHtml: `<div class="p-topo"><p class="p-tit" style="font-size:${titleSizeCqw(copy.shortStatement, 9.6, { maxWidthCqw: 83, maxHeightCqw: 40, minCqw: 5.8 })}">${escapeHtml(copy.shortStatement)}</p></div><div class="p-faixas" aria-hidden="true">${aux.stripes.map((hex) => `<span style="background:${hex}"></span>`).join("")}</div>${wrapLogoSlot("p-rodape-logo", post3Logo)}`,
  });

  const post4Bg = ensureDistinctBg(
    aux.isSingleColor ? theme.darkSurface : theme.secondarySurface,
    postsSectionBg,
    theme,
    [theme.accentSurface, theme.darkSurface],
  );
  const post4Fg = textOn(post4Bg, theme);
  const post4 = register({
    id: "post-letra-como-imagem",
    channel: "posts",
    channelLabel: "Posts",
    fileName: "post-letra-como-imagem.png",
    title: "Letra como imagem",
    usage: "Para destacar a letra da marca no feed",
    width: 1080,
    height: 1350,
    bg: post4Bg,
    fg: post4Fg,
    layout: "post-letra",
    innerHtml: `<div class="p-aa" aria-hidden="true">Aa</div><div class="p-base-letra"><p class="p-tit" style="font-size:${titleSizeCqw("Uma fonte para cada função", 8.5, { maxWidthCqw: 83, maxHeightCqw: 28, minCqw: 6.0 })}">Uma fonte para cada função</p><div class="p-simb-p">${renderSymbolForBg({ bg: post4Bg, data, theme, inlineSvg, tag: "post4_sym" })}</div></div>`,
  });

  // ---------------------------------------------------------------------------
  // 2. Carrossel (capa + 1..3 páginas + fechamento) — 1080 x 1350
  // ---------------------------------------------------------------------------
  const carSurface = "claro";
  const carSectionBg = sectionSurfaceHex(carSurface, theme);

  const car1Bg = ensureDistinctBg(theme.darkSurface, carSectionBg, theme);
  const car1Fg = textOn(car1Bg, theme);
  const car1Logo = renderLogoForSlot({
    bg: car1Bg,
    data,
    theme,
    inlineSvg,
    escapeHtml,
    tag: "car1_logo",
    slotMaxWidthCqw: 56,
  });
  const car1 = register({
    id: "carrossel-01-capa",
    channel: "carrossel",
    channelLabel: "Carrossel",
    fileName: "carrossel-01-capa.png",
    title: "Capa",
    usage: "Capa para abrir um carrossel no feed",
    width: 1080,
    height: 1350,
    bg: car1Bg,
    fg: car1Fg,
    layout: "post-frase",
    innerHtml: `<div class="p-topo"><p class="p-tit" style="font-size:${titleSizeCqw(copy.carouselCover, 12.2, { maxWidthCqw: 83, maxHeightCqw: 80, minCqw: 6.4 })}">${escapeHtml(copy.carouselCover)}</p></div>${wrapLogoSlot("p-rodape-logo", car1Logo)}`,
  });

  const midConfigs = [
    {
      id: "carrossel-02-fundo-claro",
      fileName: "carrossel-02-fundo-claro.png",
      title: "Página 2",
      usage: "Página interna de carrossel em fundo claro",
      bg: ensureDistinctBg(theme.soft, carSectionBg, theme, [aux.tint]),
      forceBadge: false,
      tag: "car2",
    },
    {
      id: "carrossel-03-fundo-escuro",
      fileName: "carrossel-03-fundo-escuro.png",
      title: "Página 3",
      usage: "Página interna de carrossel em fundo escuro",
      bg: ensureDistinctBg(theme.darkSurface, carSectionBg, theme),
      forceBadge: false,
      tag: "car3",
    },
    {
      id: "carrossel-04-fundo-colorido",
      fileName: "carrossel-04-fundo-colorido.png",
      title: "Página 4",
      usage: "Página interna de carrossel em fundo colorido",
      bg: ensureDistinctBg(
        aux.isSingleColor ? theme.accentSurface : theme.secondarySurface,
        carSectionBg,
        theme,
        [theme.accentSurface, aux.deepAlt],
      ),
      forceBadge: true,
      tag: "car4",
    },
  ];

  const carMidItems = copy.carouselPages.map((pageText, index) => {
    const cfg = midConfigs[index];
    const fg = textOn(cfg.bg, theme);
    const visual = data.hasSymbol
      ? renderSymbolForBg({
          bg: cfg.bg,
          data,
          theme,
          inlineSvg,
          tag: `${cfg.tag}_sym`,
          forceBadge: cfg.forceBadge,
        })
      : wrapLogoSlot(
          "p-car-logo",
          renderLogoForSlot({
            bg: cfg.bg,
            data,
            theme,
            inlineSvg,
            escapeHtml,
            tag: `${cfg.tag}_logo`,
            slotMaxWidthCqw: 80,
          }),
        );

    return register({
      id: cfg.id,
      channel: "carrossel",
      channelLabel: "Carrossel",
      fileName: cfg.fileName,
      title: cfg.title,
      usage: cfg.usage,
      width: 1080,
      height: 1350,
      bg: cfg.bg,
      fg,
      layout: "car-mid",
      innerHtml: `<div class="p-car-centro">${visual}</div><p class="p-tit" style="font-size:${titleSizeCqw(pageText, 8.5, { maxWidthCqw: 83, maxHeightCqw: 32, minCqw: 5.6 })}">${escapeHtml(pageText)}</p>`,
    });
  });

  const car5Bg = ensureDistinctBg(theme.accentSurface, carSectionBg, theme);
  const car5Fg = textOn(car5Bg, theme);
  const car5 = register({
    id: "carrossel-05-fechamento",
    channel: "carrossel",
    channelLabel: "Carrossel",
    fileName: "carrossel-05-fechamento.png",
    title: "Fechamento",
    usage: "Última página para fechar o carrossel",
    width: 1080,
    height: 1350,
    bg: car5Bg,
    fg: car5Fg,
    layout: "post-destaque",
    innerHtml: `<div class="p-topo"><p class="p-tit" style="font-size:${titleSizeCqw(copy.carouselClosing, 12.2, { maxWidthCqw: 83, maxHeightCqw: 76, minCqw: 6.4 })}">${escapeHtml(copy.carouselClosing)}</p></div><div class="p-simb-p">${renderSymbolForBg({ bg: car5Bg, data, theme, inlineSvg, tag: "car5_sym" })}</div>`,
  });

  const carouselItems = [car1, ...carMidItems, car5];

  // ---------------------------------------------------------------------------
  // 3. Stories (4) — 1080 x 1920
  // ---------------------------------------------------------------------------
  const storiesSurface = "escuro";
  const storiesSectionBg = sectionSurfaceHex(storiesSurface, theme);

  const st1Bg = ensureDistinctBg(theme.accentSurface, storiesSectionBg, theme);
  const st1Fg = textOn(st1Bg, theme);
  const st1 = register({
    id: "story-anuncio",
    channel: "stories",
    channelLabel: "Stories",
    fileName: "story-anuncio.png",
    title: "Anúncio",
    usage: "Story para anúncio rápido",
    width: 1080,
    height: 1920,
    bg: st1Bg,
    fg: st1Fg,
    layout: "story-anuncio",
    innerHtml: `<p class="p-tit" style="font-size:${titleSizeCqw(copy.slideOpening, 12.2, { maxWidthCqw: 83, maxHeightCqw: 66, minCqw: 6.6 })}">${escapeHtml(copy.slideOpening)}</p><div class="p-simb-story">${renderSymbolForBg({ bg: st1Bg, data, theme, inlineSvg, tag: "st1_sym" })}</div>`,
  });

  const st2Bg = ensureDistinctBg(theme.paper, storiesSectionBg, theme);
  const st2Fg = textOn(st2Bg, theme);
  const st2Muted = mutedOn(st2Bg, theme);
  const st2Logo = renderLogoForSlot({
    bg: st2Bg,
    data,
    theme,
    inlineSvg,
    escapeHtml,
    tag: "st2_logo",
    slotMaxWidthCqw: 56,
  });
  const st2 = register({
    id: "story-lista",
    channel: "stories",
    channelLabel: "Stories",
    fileName: "story-lista.png",
    title: "Lista",
    usage: "Story em lista curta",
    width: 1080,
    height: 1920,
    bg: st2Bg,
    fg: st2Fg,
    layout: "story-lista",
    innerHtml: `<div class="p-story-bloco"><p class="p-tit" style="font-size:${titleSizeCqw(copy.listTitle, 12.2, { maxWidthCqw: 83, maxHeightCqw: 44, minCqw: 6.6 })}">${escapeHtml(copy.listTitle)}</p><ul class="p-lista" style="color:${st2Muted}">${copy.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ul></div>${wrapLogoSlot("p-rodape-logo", st2Logo)}`,
  });

  const st3Bg = ensureDistinctBg(
    aux.isSingleColor ? theme.soft : theme.secondarySurface,
    storiesSectionBg,
    theme,
    [theme.soft, theme.accentSurface],
  );
  const st3Fg = textOn(st3Bg, theme);
  let st3InnerHtml;
  let st3Title;
  let st3Usage;
  if (copy.useQuestionStory) {
    const opt1Bg = ensureDistinctBg(theme.paper, st3Bg, theme);
    const opt1Fg = textOn(opt1Bg, theme);
    const opt2Bg = ensureDistinctBg(theme.darkSurface, st3Bg, theme);
    const opt2Fg = textOn(opt2Bg, theme);
    st3Title = "Pergunta";
    st3Usage = "Story para abrir conversa com duas opções";
    st3InnerHtml = `<p class="p-tit" style="font-size:${titleSizeCqw(copy.question, 12.2, { maxWidthCqw: 83, maxHeightCqw: 52, minCqw: 6.6 })}">${escapeHtml(copy.question)}</p><div class="p-opcoes"><span class="p-opcao" style="background:${opt1Bg};color:${opt1Fg}">${escapeHtml(copy.options[0])}</span><span class="p-opcao" style="background:${opt2Bg};color:${opt2Fg}">${escapeHtml(copy.options[1])}</span></div>`;
  } else {
    st3Title = "Promessa";
    st3Usage = "Story para destacar a promessa da marca";
    st3InnerHtml = `<p class="p-tit" style="font-size:${titleSizeCqw(copy.storyPromiseFallback, 11.4, { maxWidthCqw: 83, maxHeightCqw: 100, minCqw: 6.4 })}">${escapeHtml(copy.storyPromiseFallback)}</p><div class="p-simb-p">${renderSymbolForBg({ bg: st3Bg, data, theme, inlineSvg, tag: "st3_sym" })}</div>`;
  }
  const st3 = register({
    id: "story-pergunta",
    channel: "stories",
    channelLabel: "Stories",
    fileName: "story-pergunta.png",
    title: st3Title,
    usage: st3Usage,
    width: 1080,
    height: 1920,
    bg: st3Bg,
    fg: st3Fg,
    layout: "story-pergunta",
    innerHtml: st3InnerHtml,
  });

  const st4Bg = ensureDistinctBg(aux.deepAlt, storiesSectionBg, theme, [
    theme.accentSurface,
    theme.soft,
  ]);
  const st4Fg = textOn(st4Bg, theme);
  const st4 = register({
    id: "story-aviso",
    channel: "stories",
    channelLabel: "Stories",
    fileName: "story-aviso.png",
    title: "Aviso",
    usage: "Story de aviso com o símbolo em destaque",
    width: 1080,
    height: 1920,
    bg: st4Bg,
    fg: st4Fg,
    layout: "story-aviso",
    innerHtml: `<div class="p-simb-aviso">${renderSymbolForBg({ bg: st4Bg, data, theme, inlineSvg, tag: "st4_sym" })}</div><p class="p-tit" style="font-size:${titleSizeCqw(copy.storyNotice, 12.2, { maxWidthCqw: 83, maxHeightCqw: 56, minCqw: 6.4 })}">${escapeHtml(copy.storyNotice)}</p>`,
  });

  // ---------------------------------------------------------------------------
  // 4. Capas de vídeo (2) — 1280 x 720
  // ---------------------------------------------------------------------------
  const vidSurface = "claro";
  const vidSectionBg = sectionSurfaceHex(vidSurface, theme);

  const vid1Bg = ensureDistinctBg(theme.darkSurface, vidSectionBg, theme);
  const vid1Fg = textOn(vid1Bg, theme);
  const vid1Logo = renderLogoForSlot({
    bg: vid1Bg,
    data,
    theme,
    inlineSvg,
    escapeHtml,
    tag: "vid1_logo",
    slotMaxWidthCqw: 44,
    allowExpandTo80: false,
  });
  const vid1 = register({
    id: "capa-video-simbolo",
    channel: "videos",
    channelLabel: "Capas de vídeo",
    fileName: "capa-video-simbolo.png",
    title: "Tema com símbolo",
    usage: "Capa de vídeo com título e símbolo",
    width: 1280,
    height: 720,
    bg: vid1Bg,
    fg: vid1Fg,
    layout: "video-simbolo",
    innerHtml: `<div class="p-vid-esq"><p class="p-tit" style="font-size:${titleSizeCqw(copy.videoTitleMain, 9.0, { maxWidthCqw: 56, maxHeightCqw: 30, minCqw: 5.4 })}">${escapeHtml(copy.videoTitleMain)}</p>${wrapLogoSlot("p-rodape-logo-vid", vid1Logo)}</div><div class="p-vid-dir">${renderSymbolForBg({ bg: vid1Bg, data, theme, inlineSvg, tag: "vid1_sym" })}</div>`,
  });

  const vid2Bg = ensureDistinctBg(theme.accentSurface, vidSectionBg, theme);
  const vid2Fg = textOn(vid2Bg, theme);
  const vid2 = register({
    id: "capa-video-titulo",
    channel: "videos",
    channelLabel: "Capas de vídeo",
    fileName: "capa-video-titulo.png",
    title: "Título curto e grande",
    usage: "Capa de vídeo com título curto e grande",
    width: 1280,
    height: 720,
    bg: vid2Bg,
    fg: vid2Fg,
    layout: "video-titulo",
    innerHtml: `<p class="p-tit" style="font-size:${titleSizeCqw(copy.videoTitleShort, 14.8, { maxWidthCqw: 72, maxHeightCqw: 38, minCqw: 6.4 })}">${escapeHtml(copy.videoTitleShort)}</p><div class="p-simb-canto">${renderSymbolForBg({ bg: vid2Bg, data, theme, inlineSvg, tag: "vid2_sym" })}</div>`,
  });

  // ---------------------------------------------------------------------------
  // 5. Apresentação (3) — 1600 x 900
  // ---------------------------------------------------------------------------
  const apSurface = "suave";
  const apSectionBg = sectionSurfaceHex(apSurface, theme);

  const sl1Bg = ensureDistinctBg(theme.darkSurface, apSectionBg, theme);
  const sl1Fg = textOn(sl1Bg, theme);
  const sl1Logo = renderLogoForSlot({
    bg: sl1Bg,
    data,
    theme,
    inlineSvg,
    escapeHtml,
    tag: "sl1_logo",
    slotMaxWidthCqw: 52,
  });
  const sl1 = register({
    id: "slide-abertura",
    channel: "apresentacao",
    channelLabel: "Apresentação",
    fileName: "slide-abertura.png",
    title: "Abertura",
    usage: "Slide para abrir uma apresentação",
    width: 1600,
    height: 900,
    bg: sl1Bg,
    fg: sl1Fg,
    layout: "slide-abertura",
    innerHtml: `<p class="p-tit" style="font-size:${titleSizeCqw(copy.slideOpening, 9.4, { maxWidthCqw: 84, maxHeightCqw: 30, minCqw: 5.4 })}">${escapeHtml(copy.slideOpening)}</p>${wrapLogoSlot("p-rodape-logo-vid", sl1Logo)}`,
  });

  const sl2Bg = ensureDistinctBg(theme.paper, apSectionBg, theme);
  const sl2Fg = textOn(sl2Bg, theme);
  const sl2 = register({
    id: "slide-conteudo",
    channel: "apresentacao",
    channelLabel: "Apresentação",
    fileName: "slide-conteudo.png",
    title: "Conteúdo",
    usage: "Slide para apresentar três blocos de conteúdo",
    width: 1600,
    height: 900,
    bg: sl2Bg,
    fg: sl2Fg,
    layout: "slide-conteudo",
    innerHtml: `<p class="p-tit" style="font-size:${titleSizeCqw("Três cores, três funções", 5.8, { maxWidthCqw: 86, maxHeightCqw: 12, minCqw: 4.4 })}">Três cores, três funções</p><div class="p-blocos-cor">${aux.stripes.map((hex, idx) => `<div><span class="p-bloco-swatch" style="background:${hex}"></span><span class="p-bloco-leg">${escapeHtml(copy.colorLabels[idx] ?? "")}</span></div>`).join("")}</div>`,
  });

  const sl3Bg = ensureDistinctBg(
    aux.isSingleColor ? theme.accentSurface : theme.secondarySurface,
    apSectionBg,
    theme,
    [theme.accentSurface, theme.darkSurface],
  );
  const sl3Fg = textOn(sl3Bg, theme);
  const sl3 = register({
    id: "slide-virada",
    channel: "apresentacao",
    channelLabel: "Apresentação",
    fileName: "slide-virada.png",
    title: "Virada de tema",
    usage: "Slide para mudar de assunto na apresentação",
    width: 1600,
    height: 900,
    bg: sl3Bg,
    fg: sl3Fg,
    layout: "video-titulo",
    innerHtml: `<p class="p-tit" style="font-size:${titleSizeCqw(copy.slideTurn, 9.4, { maxWidthCqw: 72, maxHeightCqw: 36, minCqw: 5.4 })}">${escapeHtml(copy.slideTurn)}</p><div class="p-simb-canto">${renderSymbolForBg({ bg: sl3Bg, data, theme, inlineSvg, tag: "sl3_sym" })}</div>`,
  });

  // ---------------------------------------------------------------------------
  // 6. Email (2) — 1200 x 520
  // ---------------------------------------------------------------------------
  const emailSurface = "claro";
  const emailSectionBg = sectionSurfaceHex(emailSurface, theme);

  const em1Bg = ensureDistinctBg(aux.tint, emailSectionBg, theme, [theme.soft]);
  const em1Fg = textOn(em1Bg, theme);
  const em1Logo = renderLogoForSlot({
    bg: em1Bg,
    data,
    theme,
    inlineSvg,
    escapeHtml,
    tag: "em1_logo",
    slotMaxWidthCqw: 58,
    allowExpandTo80: false,
  });
  const em1 = register({
    id: "email-topo",
    channel: "email",
    channelLabel: "Email",
    fileName: "email-topo.png",
    title: "Topo da mensagem",
    usage: "Topo para newsletters e comunicados por email",
    width: 1200,
    height: 520,
    bg: em1Bg,
    fg: em1Fg,
    layout: "email-topo",
    innerHtml: `<div class="p-em-esq">${wrapLogoSlot("p-em-logo", em1Logo)}<p class="p-tit" style="font-size:${titleSizeCqw(copy.slideOpening, 7.3, { maxWidthCqw: 62, maxHeightCqw: 20, minCqw: 4.8 })}">${escapeHtml(copy.slideOpening)}</p></div><div class="p-em-dir">${renderSymbolForBg({ bg: em1Bg, data, theme, inlineSvg, tag: "em1_sym" })}</div>`,
  });

  const em2Bg = ensureDistinctBg(theme.soft, emailSectionBg, theme, [aux.tint]);
  const em2Fg = textOn(em2Bg, theme);
  const em2Muted = mutedOn(em2Bg, theme);
  const em2 = register({
    id: "email-assinatura",
    channel: "email",
    channelLabel: "Email",
    fileName: "email-assinatura.png",
    title: "Assinatura",
    usage: "Assinatura para fechar emails da equipe",
    width: 1200,
    height: 520,
    bg: em2Bg,
    fg: em2Fg,
    layout: "email-assina",
    innerHtml: `<div class="p-em-simb">${renderSymbolForBg({ bg: em2Bg, data, theme, inlineSvg, tag: "em2_sym", forceBadge: true })}</div><div class="p-em-dados"><p class="p-tit" style="font-size:5.2cqw">${escapeHtml(copy.contactName)}</p><p class="p-sub" style="color:${em2Muted}">${escapeHtml(copy.contactRole)}</p><p class="p-sub" style="color:${em2Muted}">${escapeHtml(copy.contactEmail)}</p></div>`,
  });

  // ---------------------------------------------------------------------------
  // 7. Cartão de visita (2) — 1050 x 600
  // ---------------------------------------------------------------------------
  const cardSurface = "suave";
  const cardSectionBg = sectionSurfaceHex(cardSurface, theme);

  const cd1Bg = ensureDistinctBg(theme.darkSurface, cardSectionBg, theme);
  const cd1Fg = textOn(cd1Bg, theme);
  const cd1Logo = renderLogoForSlot({
    bg: cd1Bg,
    data,
    theme,
    inlineSvg,
    escapeHtml,
    tag: "cd1_logo",
    slotMaxWidthCqw: 66,
  });
  const cd1 = register({
    id: "cartao-frente",
    channel: "cartao",
    channelLabel: "Cartão de visita",
    fileName: "cartao-frente.png",
    title: "Frente",
    usage: "Frente do cartão de visita com o logo",
    width: 1050,
    height: 600,
    bg: cd1Bg,
    fg: cd1Fg,
    layout: "cartao-frente",
    innerHtml: wrapLogoSlot("p-cd-logo", cd1Logo),
  });

  const cd2Bg = ensureDistinctBg(theme.paper, cardSectionBg, theme);
  const cd2Fg = textOn(cd2Bg, theme);
  const cd2Muted = mutedOn(cd2Bg, theme);
  const cd2 = register({
    id: "cartao-verso",
    channel: "cartao",
    channelLabel: "Cartão de visita",
    fileName: "cartao-verso.png",
    title: "Verso",
    usage: "Verso do cartão de visita com dados de contato",
    width: 1050,
    height: 600,
    bg: cd2Bg,
    fg: cd2Fg,
    layout: "cartao-verso",
    innerHtml: `<div class="p-cd-topo"><p class="p-tit" style="font-size:6.2cqw">${escapeHtml(copy.contactName)}</p><p class="p-sub" style="color:${cd2Muted}">${escapeHtml(copy.contactRole)}</p></div><div class="p-cd-base"><div class="p-cd-contatos"><p>${escapeHtml(copy.contactEmail)}</p><p>${escapeHtml(copy.site)}</p></div><div class="p-cd-simb">${renderSymbolForBg({ bg: cd2Bg, data, theme, inlineSvg, tag: "cd2_sym" })}</div></div>`,
  });

  // ---------------------------------------------------------------------------
  // 8. Papelaria (2) — Papel A4 1240 x 1754 e Envelope 1100 x 550
  // ---------------------------------------------------------------------------
  const papSurface =
    contrastRatio(theme.secondarySurface, theme.paper) >= 1.25
      ? "secundaria"
      : "escuro";
  const papSectionBg = sectionSurfaceHex(papSurface, theme);

  const pap1Bg = ensureDistinctBg(theme.paper, papSectionBg, theme);
  const pap1Fg = textOn(pap1Bg, theme);
  const pap1Muted = mutedOn(pap1Bg, theme);
  const papBarColor =
    contrastRatio(theme.accentSurface, pap1Bg) >= 1.4
      ? theme.accentSurface
      : theme.darkSurface;
  const pap1Logo = renderLogoForSlot({
    bg: pap1Bg,
    data,
    theme,
    inlineSvg,
    escapeHtml,
    tag: "pap1_logo",
    slotMaxWidthCqw: 52,
  });
  const pap1 = register({
    id: "papel-timbrado",
    channel: "papelaria",
    channelLabel: "Papelaria",
    fileName: "papel-timbrado.png",
    title: "Papel timbrado",
    usage: "Folha A4 para cartas, propostas e documentos",
    width: 1240,
    height: 1754,
    bg: pap1Bg,
    fg: pap1Fg,
    layout: "papel-a4",
    innerHtml: `${wrapLogoSlot("p-a4-logo", pap1Logo)}<div class="p-a4-corpo"><p class="p-tit" style="font-size:4.8cqw">Assunto da carta</p><p class="p-a4-txt" style="color:${pap1Muted}">Escreva aqui a primeira frase da mensagem. O texto usa ${escapeHtml(copy.bodyFontName)}, com margem larga dos dois lados e leitura confortável no papel.</p><p class="p-a4-txt" style="color:${pap1Muted}">Um parágrafo por assunto. Feche com o próximo passo e a data combinada.</p></div><p class="p-a4-site" style="color:${pap1Muted}">${escapeHtml(copy.site)}</p><span class="p-faixa-base" style="background:${papBarColor}" aria-hidden="true"></span>`,
  });

  const pap2Bg = ensureDistinctBg(theme.paper, papSectionBg, theme);
  const pap2Fg = textOn(pap2Bg, theme);
  const pap2Logo = renderLogoForSlot({
    bg: pap2Bg,
    data,
    theme,
    inlineSvg,
    escapeHtml,
    tag: "pap2_logo",
    slotMaxWidthCqw: 48,
  });
  const pap2 = register({
    id: "envelope",
    channel: "papelaria",
    channelLabel: "Papelaria",
    fileName: "envelope.png",
    title: "Envelope",
    usage: "Envelope para envios e documentos impressos",
    width: 1100,
    height: 550,
    bg: pap2Bg,
    fg: pap2Fg,
    layout: "envelope",
    innerHtml: `${wrapLogoSlot("p-env-logo", pap2Logo)}<div class="p-env-end"><p>Nome de quem recebe</p><p>Rua, número e bairro</p><p>Cidade, estado e CEP</p></div><span class="p-faixa-base" style="background:${papBarColor}" aria-hidden="true"></span>`,
  });

  // ---------------------------------------------------------------------------
  // 9. Site e aplicativo (2) — 1440 x 900 e 720 x 900
  // ---------------------------------------------------------------------------
  const siteSurface = "suave";
  const siteSectionBg = sectionSurfaceHex(siteSurface, theme);

  const site1Bg = ensureDistinctBg(theme.paper, siteSectionBg, theme);
  const site1Fg = textOn(site1Bg, theme);
  const site1Muted = mutedOn(site1Bg, theme);
  const siteBtnBg = ensureDistinctBg(theme.accentSurface, site1Bg, theme);
  const siteBtnFg = textOn(siteBtnBg, theme);
  const siteNavBtnBg = theme.darkSurface;
  const siteNavBtnFg = textOn(siteNavBtnBg, theme);
  const siteHeroBg = ensureDistinctBg(
    aux.isSingleColor ? theme.darkSurface : theme.secondarySurface,
    site1Bg,
    theme,
    [theme.accentSurface, theme.darkSurface],
  );
  const site1Logo = renderLogoForSlot({
    bg: site1Bg,
    data,
    theme,
    inlineSvg,
    escapeHtml,
    tag: "site1_logo",
    slotMaxWidthCqw: 36,
    allowExpandTo80: false,
  });
  const site1 = register({
    id: "site-pagina-inicial",
    channel: "site",
    channelLabel: "Site e aplicativo",
    fileName: "site-pagina-inicial.png",
    title: "Site",
    usage: "Referência de abertura para a página inicial do site",
    width: 1440,
    height: 900,
    bg: site1Bg,
    fg: site1Fg,
    layout: "site-home",
    innerHtml: `<div class="p-site-nav">${wrapLogoSlot("p-site-logo", site1Logo)}<div class="p-site-links"><span>${escapeHtml(copy.siteNav[0])}</span><span>${escapeHtml(copy.siteNav[1])}</span><span class="p-pilula-nav" style="background:${siteNavBtnBg};color:${siteNavBtnFg}">Entrar</span></div></div><div class="p-site-grid"><div class="p-site-col"><p class="p-tit" style="font-size:${titleSizeCqw(copy.headline, 7.6, { maxWidthCqw: 48, maxHeightCqw: 28, minCqw: 4.8 })}">${escapeHtml(copy.headline)}</p><p class="p-site-txt" style="color:${site1Muted}">${escapeHtml(copy.bodyLead)}</p><span class="p-cta" style="background:${siteBtnBg};color:${siteBtnFg}">${escapeHtml(copy.cta)}</span></div><div class="p-site-caixa" style="background:${siteHeroBg}">${renderSymbolForBg({ bg: siteHeroBg, data, theme, inlineSvg, tag: "site1_sym" })}</div></div>`,
  });

  const appBg = ensureDistinctBg(theme.darkSurface, siteSectionBg, theme);
  const appFg = textOn(appBg, theme);
  const appBtnBg = ensureDistinctBg(theme.accentSurface, appBg, theme, [
    theme.paper,
  ]);
  const appBtnFg = textOn(appBtnBg, theme);
  const site2 = register({
    id: "aplicativo-entrada",
    channel: "site",
    channelLabel: "Site e aplicativo",
    fileName: "aplicativo-entrada.png",
    title: "Aplicativo",
    usage: "Referência de tela inicial para aplicativo",
    width: 720,
    height: 900,
    bg: appBg,
    fg: appFg,
    layout: "app-tela",
    innerHtml: `<div class="p-app-simb">${renderSymbolForBg({ bg: appBg, data, theme, inlineSvg, tag: "app_sym" })}</div><div class="p-app-base"><p class="p-tit" style="font-size:${titleSizeCqw(copy.appTitle, 10.2, { maxWidthCqw: 80, maxHeightCqw: 30, minCqw: 6.2 })}">${escapeHtml(copy.appTitle)}</p><span class="p-app-btn" style="background:${appBtnBg};color:${appBtnFg}">${escapeHtml(copy.appAction)}</span></div>`,
  });

  // ---------------------------------------------------------------------------
  // 10. Avatar e ícones (seção do guia + peça exportável 1080 x 1080)
  // ---------------------------------------------------------------------------
  const iconSurface =
    contrastRatio(theme.secondarySurface, theme.darkSurface) >= 1.25
      ? "secundaria"
      : "suave";
  const iconSectionBg = sectionSurfaceHex(iconSurface, theme);
  const avatarBg = ensureDistinctBg(theme.darkSurface, iconSectionBg, theme, [
    theme.accentSurface,
    theme.paper,
  ]);
  const avatarFg = textOn(avatarBg, theme);

  const avatarSymbolHtml = data.hasSymbol
    ? renderSymbolForBg({ bg: avatarBg, data, theme, inlineSvg, tag: "avatar_png" })
    : renderMonogramBadge(copy.brandName, theme, {
        bg: avatarBg,
        fg: avatarFg,
        round: false,
      });

  register({
    id: "avatar-perfil",
    channel: "avatar",
    channelLabel: "Avatar e ícones",
    fileName: "avatar-perfil.png",
    title: "Avatar de perfil",
    usage: "Foto de perfil quadrada para redes e aplicativos",
    width: 1080,
    height: 1080,
    bg: avatarBg,
    fg: avatarFg,
    layout: "avatar-quad",
    innerHtml: `<div class="p-avatar-inner">${avatarSymbolHtml}</div>`,
  });

  const iconSizes = [
    { size: 260, label: "Perfil", round: true },
    { size: 180, label: "Aplicativo", round: false },
    { size: 96, label: "Atalho", round: false },
    { size: 48, label: "Barra", round: false },
    { size: 32, label: "Aba", round: false },
  ];

  const iconItemsHtml = iconSizes
    .map(({ size, label, round }) => {
      const inner = data.hasSymbol
        ? renderSymbolForBg({
            bg: round ? avatarBg : iconSectionBg,
            data,
            theme,
            inlineSvg,
            tag: `ico_${size}`,
            forceBadge: !round,
          })
        : renderMonogramBadge(copy.brandName, theme, {
            bg: avatarBg,
            fg: avatarFg,
            round,
          });
      const style = round
        ? `width:${size}px;height:${size}px;border-radius:50%;background:${avatarBg};padding:${Math.round(size * 0.14)}px;font-size:${Math.round(size * 0.56)}px`
        : `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.74)}px`;
      return `<figure><span style="${style}">${inner}</span><figcaption><b>${escapeHtml(label)}</b>${size} px</figcaption></figure>`;
    })
    .join("");

  const iconsSection = {
    id: "icones",
    footerTitle: "Avatar e ícones",
    className: `${iconSurface} icones`,
    html: `<h2>Do avatar ao favicon</h2><div class="icones-linha">${iconItemsHtml}</div>`,
  };

  // Monta as 10 seções na ordem exata do contrato
  const sections = [
    makeRowSection({
      id: "pecas",
      navLabel: "Exemplos",
      footerTitle: "Posts",
      heading: "Posts para o feed",
      surfaceClass: postsSurface,
      rowHeight: 460,
      items: [post1, post2, post3, post4],
    }),
    makeRowSection({
      id: "carrossel",
      footerTitle: "Carrossel",
      heading: "Carrossel, da capa ao fechamento",
      surfaceClass: carSurface,
      rowHeight: 390,
      items: carouselItems,
    }),
    makeRowSection({
      id: "stories",
      footerTitle: "Stories",
      heading: "Stories",
      surfaceClass: storiesSurface,
      rowHeight: 490,
      items: [st1, st2, st3, st4],
    }),
    makeRowSection({
      id: "videos",
      footerTitle: "Vídeo",
      heading: "Capas de vídeo",
      surfaceClass: vidSurface,
      rowHeight: 420,
      items: [vid1, vid2],
    }),
    makeRowSection({
      id: "apresentacao",
      footerTitle: "Apresentação",
      heading: "Slides de apresentação",
      surfaceClass: apSurface,
      rowHeight: 255,
      items: [sl1, sl2, sl3],
    }),
    makeRowSection({
      id: "email",
      footerTitle: "Email",
      heading: "Topo e assinatura de email",
      surfaceClass: emailSurface,
      rowHeight: 295,
      items: [em1, em2],
    }),
    makeRowSection({
      id: "papelaria",
      footerTitle: "Cartão",
      heading: "Cartão de visita",
      surfaceClass: cardSurface,
      rowHeight: 430,
      items: [cd1, cd2],
    }),
    makeRowSection({
      id: "papel",
      footerTitle: "Papelaria",
      heading: "Papel timbrado e envelope",
      surfaceClass: papSurface,
      rowHeight: 470,
      items: [pap1, pap2],
    }),
    makeRowSection({
      id: "site",
      footerTitle: "Site",
      heading: "Página inicial e aplicativo",
      surfaceClass: siteSurface,
      rowHeight: 410,
      items: [site1, site2],
    }),
    iconsSection,
  ];

  if (relativeLuminance(sectionSurfaceHex(storiesSurface, theme)) < 0.2) {
    sections[2].footerColors = {
      left: theme.lightMuted,
      right: theme.lightMuted,
    };
  }

  return { sections, pieces };
}
