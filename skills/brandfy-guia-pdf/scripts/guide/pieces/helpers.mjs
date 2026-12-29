/**
 * Auxiliares das peças de exemplo por canal: derivação de textos da marca sem
 * cortar frases no meio, degraus tipográficos em cqw que só reduzem quando o
 * texto não cabe na área livre, superfícies com contraste calculado e seleção
 * da versão correta do logo (incluindo regra de logo longo > 6:1).
 */

import {
  contrastRatio,
  normalizeHex,
  pickReadableColor,
  relativeLuminance,
} from "../color.mjs";
import { getSvgAspectRatio } from "../svg.mjs";

const LONG_LOGO_RATIO = 6;
const MIN_NAME_HEIGHT_CQW = 2.4;

/**
 * Simula a quebra de linhas de um texto dentro de uma largura em cqw para
 * estimar se ele cabe na área livre no tamanho de fonte candidato.
 *
 * @param {string} text Texto completo.
 * @param {number} sizeCqw Tamanho de fonte candidato em cqw.
 * @param {number} maxWidthCqw Largura disponível em cqw.
 * @param {number} lineHeight Altura de linha (ex.: 1.08).
 * @returns {{ lines: number, heightCqw: number, fitsWidth: boolean }}
 */
function measureWrappedCqw(text, sizeCqw, maxWidthCqw, lineHeight) {
  const words = text.split(/\s+/).filter(Boolean);
  const avgCharFactor = 0.56;
  const maxWordFactor = 0.58;
  const longestWord = words.reduce((max, w) => Math.max(max, w.length), 0);
  const fitsWidth = longestWord * maxWordFactor * sizeCqw <= maxWidthCqw;

  const charsPerLine = Math.max(4, Math.floor(maxWidthCqw / (avgCharFactor * sizeCqw)));
  let lines = 1;
  let current = 0;

  for (const word of words) {
    if (current === 0) {
      current = word.length;
    } else if (current + 1 + word.length <= charsPerLine) {
      current += 1 + word.length;
    } else {
      lines += 1;
      current = word.length;
    }
  }

  return {
    lines,
    heightCqw: lines * sizeCqw * lineHeight,
    fitsWidth,
  };
}

/**
 * Calcula o tamanho de fonte em cqw a partir do ponto de partida aprovado.
 * Só reduz o degrau quando o texto realmente não cabe na área livre
 * (`maxWidthCqw` × `maxHeightCqw`) ou quando uma palavra isolada excede a largura.
 *
 * @param {string} text Texto do título.
 * @param {number} baseCqw Ponto de partida aprovado em cqw.
 * @param {{
 *   maxWidthCqw?: number,
 *   maxHeightCqw?: number,
 *   minCqw?: number,
 *   lineHeight?: number,
 * }} [options] Dimensões da área livre.
 * @returns {string} Valor CSS em cqw com duas casas decimais.
 */
export function titleSizeCqw(
  text,
  baseCqw,
  {
    maxWidthCqw = 83,
    maxHeightCqw = 56,
    minCqw = 5.0,
    lineHeight = 1.08,
  } = {},
) {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return `${baseCqw.toFixed(2)}cqw`;

  const steps = [1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52, 0.45];
  for (const factor of steps) {
    const candidate = Math.max(minCqw, baseCqw * factor);
    const measured = measureWrappedCqw(clean, candidate, maxWidthCqw, lineHeight);
    if (measured.fitsWidth && measured.heightCqw <= maxHeightCqw) {
      return `${candidate.toFixed(2)}cqw`;
    }
    if (candidate <= minCqw) break;
  }

  return `${minCqw.toFixed(2)}cqw`;
}

/**
 * Verifica se uma frase inteira cabe na área livre sem precisar cortá-la,
 * considerando o menor degrau permitido.
 *
 * @param {string} text Frase inteira candidata.
 * @param {number} maxWidthCqw Largura disponível em cqw.
 * @param {number} maxHeightCqw Altura disponível em cqw.
 * @param {number} [minCqw=5.4] Menor degrau aceitável.
 * @returns {boolean}
 */
export function fitsCompletePhrase(
  text,
  maxWidthCqw,
  maxHeightCqw,
  minCqw = 5.4,
) {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return false;
  const measured = measureWrappedCqw(clean, minCqw, maxWidthCqw, 1.1);
  return measured.fitsWidth && measured.heightCqw <= maxHeightCqw;
}

/**
 * Escolhe a primeira frase completa da lista que cabe no limite informado,
 * sem nunca cortar uma frase no meio.
 *
 * @param {Array<string | null | undefined>} candidates Candidatos em ordem de prioridade.
 * @param {number} maxChars Comprimento máximo aceito para a frase inteira.
 * @returns {string}
 */
export function pickCompletePhrase(candidates, maxChars) {
  const cleanList = [];
  for (const raw of candidates) {
    const text = String(raw ?? "").replace(/\s+/g, " ").trim();
    if (!text) continue;
    cleanList.push(text);
    // Se houver mais de uma sentença separada por ponto final, a primeira sentença
    // inteira também é uma candidata completa válida.
    const sentences = text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
    if (sentences.length > 1) {
      cleanList.push(sentences[0]);
    }
  }

  for (const item of cleanList) {
    if (item.length <= maxChars) return item;
  }

  // Último recurso: devolve a menor frase inteira disponível sem cortar no meio.
  cleanList.sort((a, b) => a.length - b.length);
  return cleanList[0] ?? "";
}

/**
 * Extrai a letra inicial representativa do nome da marca para uso em selo
 * tipográfico quando a marca não possui símbolo.
 *
 * @param {string} brandName Nome oficial da marca.
 * @returns {string}
 */
export function brandInitial(brandName) {
  const clean = String(brandName ?? "").trim();
  const match = clean.match(/[\p{L}\p{N}]/u);
  return (match ? match[0] : "M").toUpperCase();
}

/**
 * Deriva os textos usados nas peças exclusivamente a partir de guide.pieces
 * (quando presente) e dos campos já definidos na própria marca.
 *
 * Nunca corta uma frase no meio e nunca inventa números, depoimentos, preços,
 * prazos ou promoções.
 *
 * @param {object} data Dados consolidados de loadBrandData().
 * @returns {object} Dicionário de textos prontos para as peças.
 */
export function derivePieceCopy(data) {
  const { guide, resolvedColors, fonts } = data;
  const custom = guide.pieces ?? {};
  const customCarousel = custom.carousel ?? {};
  const name = String(guide.name ?? "Marca").trim();
  const summary = String(guide.summary ?? "").trim();
  const promise = String(guide.promise ?? "").trim();
  const prefer = Array.isArray(guide.voice?.prefer)
    ? guide.voice.prefer.map((item) => String(item).trim()).filter(Boolean)
    : [];
  const values = Array.isArray(guide.values) ? guide.values : [];
  const valueNames = values
    .map((v) => String(v?.name ?? "").trim())
    .filter(Boolean);
  const valueTexts = values
    .map((v) => String(v?.text ?? "").trim())
    .filter(Boolean);
  const hierarchy = Array.isArray(guide.typography?.hierarchy)
    ? guide.typography.hierarchy
        .map((item) => String(item?.text ?? "").trim())
        .filter(Boolean)
    : [];

  const firstHierarchy = hierarchy[0] ?? "";
  const secondHierarchy = hierarchy[1] ?? "";
  const thirdHierarchy = hierarchy[2] ?? "";

  const headline =
    custom.headline?.trim() ||
    pickCompletePhrase([firstHierarchy, summary, promise, valueNames[0], name], 46);

  const bigStatement =
    custom.message?.trim() ||
    pickCompletePhrase([summary, promise, prefer[0], valueTexts[0], firstHierarchy, name], 64);

  const shortStatement =
    pickCompletePhrase([prefer[0], secondHierarchy, valueTexts[0], summary, name], 48);

  const bodyLead =
    custom.message?.trim() ||
    pickCompletePhrase([summary, promise, prefer[0], `${name}, em uma única fonte.`], 84);

  // Story de lista: sem pieces, usa "O que nos guia" e até 3 nomes de valores.
  const listTitle = custom.listTitle?.trim() || "O que nos guia";
  const steps =
    Array.isArray(custom.steps) && custom.steps.length >= 2
      ? custom.steps.slice(0, 4).map((s) => String(s).trim())
      : valueNames.length >= 2
        ? valueNames.slice(0, 3)
        : prefer.length >= 2
          ? prefer.slice(0, 3)
          : [summary || promise || name].filter(Boolean);

  // Story de pergunta: com >= 2 valores usa pergunta + 2 valores; com < 2 usa promessa.
  const hasCustomQuestion =
    Boolean(custom.question?.trim()) &&
    Array.isArray(custom.options) &&
    custom.options.length >= 2;
  const useQuestionStory = hasCustomQuestion || valueNames.length >= 2;
  const question = hasCustomQuestion
    ? custom.question.trim()
    : "O que pesa mais para você?";
  const options = hasCustomQuestion
    ? [String(custom.options[0]).trim(), String(custom.options[1]).trim()]
    : valueNames.slice(0, 2);
  const storyPromiseFallback = pickCompletePhrase(
    [promise, summary, firstHierarchy, name],
    76,
  );

  const cta = custom.cta?.trim() || "Conhecer a marca";
  const site = custom.site?.trim() || "suaempresa.com";

  // Carrossel: sem pieces.carousel, usa capa principal + páginas com nomes de
  // valores (ou voice.prefer se faltar; menos páginas se ainda faltar) + CTA.
  const carouselCover = customCarousel.cover?.trim() || headline;
  let carouselPages;
  if (Array.isArray(customCarousel.pages) && customCarousel.pages.length > 0) {
    carouselPages = customCarousel.pages
      .slice(0, 3)
      .map((item) => String(item).trim())
      .filter(Boolean);
  } else {
    carouselPages = [...valueNames.slice(0, 3)];
    if (carouselPages.length < 3) {
      for (const line of prefer) {
        if (carouselPages.length >= 3) break;
        if (line.length <= 56 && !carouselPages.includes(line)) {
          carouselPages.push(line);
        }
      }
    }
  }
  const carouselClosing = customCarousel.closing?.trim() || cta;

  const videoTitleMain = pickCompletePhrase(
    [custom.headline?.trim(), firstHierarchy, summary, valueNames[0], name],
    42,
  );

  const videoTitleShort = pickCompletePhrase(
    [secondHierarchy, valueNames[0], firstHierarchy, headline, name],
    34,
  );

  const slideOpening = pickCompletePhrase(
    [custom.headline?.trim(), firstHierarchy, summary, valueNames[0], name],
    40,
  );

  const slideTurn = pickCompletePhrase(
    [valueTexts[0], thirdHierarchy, prefer[0], summary, promise, name],
    48,
  );

  const storyNotice = pickCompletePhrase(
    [secondHierarchy, thirdHierarchy, valueNames[0], headline, name],
    34,
  );

  const colorLabels =
    resolvedColors.length >= 3
      ? resolvedColors.slice(0, 3).map((c) => c.name)
      : ["Base", "Destaque", "Apoio"];

  const bodyFontName = fonts.body?.name || fonts.heading?.name || "a fonte da marca";

  return {
    brandName: name,
    headline,
    bigStatement,
    shortStatement,
    bodyLead,
    listTitle,
    steps,
    useQuestionStory,
    question,
    options,
    storyPromiseFallback,
    cta,
    site,
    carouselCover,
    carouselPages,
    carouselClosing,
    videoTitleMain,
    videoTitleShort,
    slideOpening,
    slideTurn,
    storyNotice,
    colorLabels,
    bodyFontName,
    contactName: "Seu nome",
    contactRole: "Seu cargo",
    contactEmail: "seuemail@suaempresa.com",
    siteNav: ["Guia", "Sobre"],
    appTitle: "Entre na sua conta",
    appAction: "Continuar",
  };
}

/**
 * Classifica uma superfície hexadecimal como escura, clara ou colorida.
 *
 * @param {string} hex Cor hexadecimal normalizada.
 * @param {object} theme Tema derivado por deriveTheme().
 * @returns {"dark" | "light" | "color"}
 */
export function classifySurface(hex, theme) {
  const norm = normalizeHex(hex) ?? "#FFFFFF";
  if (norm === theme.paper || norm === theme.soft) return "light";
  if (norm === theme.darkSurface) return "dark";
  const lum = relativeLuminance(norm);
  if (lum < 0.14) return "dark";
  if (lum >= 0.82 && norm !== theme.accentSurface && norm !== theme.secondarySurface) {
    return "light";
  }
  return "color";
}

/**
 * Calcula a cor de texto principal com contraste WCAG >= 4,5:1 para o fundo.
 *
 * @param {string} bg Fundo hexadecimal.
 * @param {object} theme Tema derivado.
 * @returns {string}
 */
export function textOn(bg, theme) {
  return pickReadableColor(
    bg,
    [theme.ink, theme.lightText, "#111111", "#FFFFFF"],
    4.5,
  );
}

/**
 * Calcula a cor de texto secundário com contraste WCAG >= 4,5:1 para o fundo.
 *
 * @param {string} bg Fundo hexadecimal.
 * @param {object} theme Tema derivado.
 * @returns {string}
 */
export function mutedOn(bg, theme) {
  return pickReadableColor(
    bg,
    [theme.inkMuted, theme.lightMuted, theme.ink, theme.lightText, "#111111", "#FFFFFF"],
    4.5,
  );
}

/**
 * Devolve um fundo que nunca coincide com o fundo da seção onde a peça aparece.
 *
 * @param {string} preferred Cor desejada para a peça.
 * @param {string} sectionBg Cor de fundo da seção do guia.
 * @param {object} theme Tema derivado.
 * @param {string[]} [extras] Alternativas extras da paleta.
 * @returns {string}
 */
export function ensureDistinctBg(preferred, sectionBg, theme, extras = []) {
  const normSection = normalizeHex(sectionBg) ?? theme.paper;
  const normPreferred = normalizeHex(preferred);

  if (normPreferred && normPreferred !== normSection) {
    const isLightPair =
      (normPreferred === theme.paper && normSection === theme.soft) ||
      (normPreferred === theme.soft && normSection === theme.paper) ||
      (relativeLuminance(normPreferred) >= 0.72 &&
        normSection === theme.paper &&
        contrastRatio(normPreferred, normSection) >= 1.05);
    if (isLightPair || contrastRatio(normPreferred, normSection) >= 1.15) {
      return normPreferred;
    }
  }

  const candidates = [
    ...extras,
    theme.paper,
    theme.darkSurface,
    theme.accentSurface,
    theme.secondarySurface,
    theme.soft,
  ]
    .map(normalizeHex)
    .filter(Boolean);

  for (const hex of candidates) {
    if (hex !== normSection && contrastRatio(hex, normSection) >= 1.15) {
      return hex;
    }
  }
  for (const hex of candidates) {
    if (hex !== normSection) return hex;
  }
  return relativeLuminance(normSection) > 0.4 ? "#111111" : "#FFFFFF";
}

/**
 * Resolve cores auxiliares derivadas da paleta (tom suave para topo de email,
 * tom escuro alternativo para o quarto story e três faixas de cor).
 *
 * @param {object} data Dados consolidados da marca.
 * @param {object} theme Tema derivado.
 * @returns {{
 *   tint: string,
 *   deepAlt: string,
 *   stripes: [string, string, string],
 *   isSingleColor: boolean,
 * }}
 */
export function deriveAuxColors(data, theme) {
  const primary = data.palette.families?.primary ?? {};
  const accent = data.palette.families?.accent ?? {};
  const neutral = data.palette.families?.neutral ?? {};

  const primarySteps = Object.entries(primary)
    .map(([k, v]) => [Number(k), normalizeHex(v)])
    .filter(([, v]) => Boolean(v))
    .sort((a, b) => a[0] - b[0]);

  const lightTintCandidate = primarySteps.find(
    ([, hex]) => relativeLuminance(hex) >= 0.72 && contrastRatio(hex, theme.paper) >= 1.08,
  )?.[1];
  const tint = lightTintCandidate ?? theme.soft;

  const deepAltCandidate = primarySteps
    .slice()
    .reverse()
    .find(
      ([, hex]) =>
        relativeLuminance(hex) >= 0.04 &&
        relativeLuminance(hex) <= 0.25 &&
        contrastRatio(hex, theme.darkSurface) >= 1.35,
    )?.[1];
  const deepAlt =
    deepAltCandidate ??
    (contrastRatio(theme.accentSurface, theme.darkSurface) >= 1.4
      ? theme.accentSurface
      : theme.secondarySurface);

  const isSingleColor =
    !theme.hasDistinctAccent || !theme.hasDistinctSecondary;

  const midNeutral =
    normalizeHex(neutral[200]) ??
    normalizeHex(neutral[300]) ??
    theme.border;

  const stripePool = [
    theme.darkSurface,
    theme.accentSurface,
    theme.secondarySurface,
    normalizeHex(primary[500]),
    normalizeHex(accent[500]),
    normalizeHex(primary[300]),
    midNeutral,
  ]
    .map(normalizeHex)
    .filter(Boolean);

  const uniqueStripes = [];
  for (const hex of stripePool) {
    if (uniqueStripes.every((existing) => contrastRatio(existing, hex) >= 1.15)) {
      uniqueStripes.push(hex);
    }
    if (uniqueStripes.length === 3) break;
  }
  while (uniqueStripes.length < 3) {
    uniqueStripes.push(
      uniqueStripes.length === 1 ? theme.accentSurface : theme.border,
    );
  }

  return {
    tint,
    deepAlt,
    stripes: /** @type {[string, string, string]} */ (uniqueStripes.slice(0, 3)),
    isSingleColor,
  };
}

/**
 * Renderiza o monograma tipográfico na fonte da marca para marcas sem símbolo.
 *
 * @param {string} brandName Nome da marca.
 * @param {object} theme Tema derivado.
 * @param {{ bg?: string, fg?: string, round?: boolean }} [options]
 * @returns {string}
 */
export function renderMonogramBadge(brandName, theme, options = {}) {
  const initial = brandInitial(brandName);
  const bg = options.bg ?? theme.darkSurface;
  const fg = options.fg ?? textOn(bg, theme);
  const shapeClass = options.round ? " peca-mono-redondo" : "";
  return `<span class="peca-mono${shapeClass}" style="background:${bg};color:${fg}" aria-hidden="true">${initial}</span>`;
}

/**
 * Seleciona e renderiza o símbolo adequado para o fundo da peça, obedecendo
 * às regras do guia.
 *
 * @param {object} params
 * @returns {string}
 */
export function renderSymbolForBg({
  bg,
  data,
  theme,
  inlineSvg,
  tag,
  forceBadge = false,
}) {
  const kind = classifySurface(bg, theme);
  const { logos, hasSymbol, guide } = data;

  if (!hasSymbol) {
    const badgeBg =
      kind === "dark"
        ? theme.accentSurface !== theme.darkSurface
          ? theme.accentSurface
          : theme.paper
        : theme.darkSurface;
    return renderMonogramBadge(guide.name, theme, { bg: badgeBg });
  }

  let asset = null;
  if (forceBadge || kind === "color") {
    asset = logos.icon ?? (kind === "dark" ? logos.iconDark : logos.iconLight);
  } else if (kind === "dark") {
    asset = logos.iconDark ?? logos.icon ?? logos.iconLight;
  } else {
    asset = logos.iconLight ?? logos.icon ?? logos.iconDark;
  }

  if (!asset) {
    return renderMonogramBadge(guide.name, theme);
  }

  return inlineSvg(asset, tag, {
    ariaLabel: `Símbolo de ${guide.name}`,
  });
}

/**
 * Avalia se o logo com nome cabe legível no espaço dado ou se deve ampliar até
 * 80% da largura da peça (quando proporção > 6:1) ou trocar só para o símbolo
 * (quando a altura efetiva do nome ficaria abaixo de 2,4% da largura da peça).
 *
 * @param {{
 *   bg: string,
 *   data: object,
 *   theme: object,
 *   inlineSvg: Function,
 *   escapeHtml: Function,
 *   tag: string,
 *   slotMaxWidthCqw?: number,
 *   allowExpandTo80?: boolean,
 * }} params
 * @returns {{ html: string, isLong: boolean, fellBackToSymbol: boolean }}
 */
export function renderLogoForSlot({
  bg,
  data,
  theme,
  inlineSvg,
  escapeHtml,
  tag,
  slotMaxWidthCqw = 56,
  allowExpandTo80 = true,
}) {
  const { logos, guide, hasSymbol } = data;
  const fg = textOn(bg, theme);
  const wantsLightLogo = relativeLuminance(fg) > 0.5;

  const asset = wantsLightLogo
    ? logos.logoDark ?? logos.logoLight
    : logos.logoLight ?? logos.logoDark;

  if (!asset) {
    return {
      html: `<span class="peca-nome-texto" style="color:${fg}">${escapeHtml(guide.name)}</span>`,
      isLong: false,
      fellBackToSymbol: false,
    };
  }

  const ratio = getSvgAspectRatio(asset.content) ?? 3.5;
  const isLong = ratio > LONG_LOGO_RATIO;
  const effectiveWidthCqw = isLong && allowExpandTo80
    ? Math.max(slotMaxWidthCqw, 80)
    : slotMaxWidthCqw;

  // Em assinatura com símbolo (build-wordmark), a altura do nome é ~50% do viewBox.
  const nameHeightRatio = hasSymbol ? 0.5 : 1;
  const estimatedNameHeightCqw = (effectiveWidthCqw / ratio) * nameHeightRatio;

  if (isLong && hasSymbol && estimatedNameHeightCqw < MIN_NAME_HEIGHT_CQW) {
    return {
      html: renderSymbolForBg({ bg, data, theme, inlineSvg, tag: `${tag}_sym` }),
      isLong: true,
      fellBackToSymbol: true,
    };
  }

  return {
    html: inlineSvg(asset, tag, { ariaLabel: `Logo de ${guide.name}` }),
    isLong,
    fellBackToSymbol: false,
  };
}

/**
 * Atalho de compatibilidade que devolve apenas o HTML do logo adequado ao fundo.
 *
 * @param {object} params
 * @returns {string}
 */
export function renderLogoForBg(params) {
  return renderLogoForSlot(params).html;
}
