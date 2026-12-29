/**
 * Montagem das seções HTML do guia da marca (web responsiva e PDF 16:9).
 *
 * Todo texto vindo dos dados passa por escapeHtml() e todo SVG inline recebe
 * prefixo único de ID para evitar colisões entre cópias.
 */

import {
  buildContrastPairs,
  formatRatio,
  hexToRgb,
  pickReadableColor,
} from "./color.mjs";
import { weightLabel } from "./data.mjs";
import { buildPieceSections } from "./pieces.mjs";
import {
  createWrongColorSvg,
  escapeHtml,
  getSvgAspectRatio,
  prepareInlineSvg,
} from "./svg.mjs";

const COUNT_WORDS = new Map([
  [2, "Dois"],
  [3, "Três"],
  [4, "Quatro"],
  [5, "Cinco"],
  [6, "Seis"],
]);

const DEFAULT_SCALE_NAMES = {
  primary: "Cor principal",
  accent: "Cor de destaque",
  neutral: "Neutros",
};

/**
 * Extrai o primeiro número inteiro de uma medida textual como "120 px".
 *
 * @param {string | undefined} raw Texto da medida.
 * @param {number} fallback Valor padrão.
 * @returns {number}
 */
function parsePixels(raw, fallback) {
  const match = String(raw ?? "").match(/(\d+)/);
  if (!match) return fallback;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Gera os blocos @font-face locais a partir de fonts.json.
 *
 * @param {{ heading: object | null, body: object | null }} fonts Fontes resolvidas.
 * @returns {string}
 */
function buildFontFaceCss(fonts) {
  const rules = [];
  const emitFamily = (alias, family) => {
    if (!family) return;
    for (const face of family.faces ?? []) {
      const range = face.unicodeRange
        ? `unicode-range:${face.unicodeRange};`
        : "";
      rules.push(
        `@font-face{font-family:"${alias}";src:url("fontes/${encodeURI(face.fileName)}") format("${face.format}");font-weight:${face.weight};font-style:${face.style};font-display:swap;${range}}`,
      );
    }
  };
  emitFamily("Marca Titulo", fonts.heading);
  emitFamily("Marca Texto", fonts.body ?? fonts.heading);
  return rules.join("\n");
}

/**
 * Gera o bloco :root com as variáveis adaptativas do tema e das fontes.
 *
 * @param {object} theme Tema derivado por deriveTheme().
 * @param {{ heading: object | null, body: object | null }} fonts Fontes resolvidas.
 * @returns {string}
 */
function buildRootVariables(theme, fonts) {
  const headingFallback = fonts.heading?.fallback || "system-ui, sans-serif";
  const bodyFallback =
    fonts.body?.fallback || fonts.heading?.fallback || "system-ui, sans-serif";
  const headingFamily = fonts.heading
    ? `"Marca Titulo", ${headingFallback}`
    : headingFallback;
  const bodyFamily =
    fonts.body || fonts.heading
      ? `"Marca Texto", ${bodyFallback}`
      : bodyFallback;
  const headingWeight =
    fonts.heading?.weights?.length > 0
      ? Math.max(...fonts.heading.weights)
      : 800;

  return [
    ":root{",
    `--papel:${theme.paper};`,
    `--suave:${theme.soft};`,
    `--tinta:${theme.ink};`,
    `--tinta2:${theme.inkMuted};`,
    `--linha:${theme.border};`,
    `--fundo:${theme.darkSurface};`,
    `--claro:${theme.lightText};`,
    `--claro2:${theme.lightMuted};`,
    `--acento:${theme.accentSurface};`,
    `--sobre-acento:${theme.onAccent};`,
    `--secundaria:${theme.secondarySurface};`,
    `--sobre-secundaria:${theme.onSecondary};`,
    `--foco:${theme.focusLight};`,
    `--sobre-foco:${theme.onFocusLight};`,
    `--foco-d:${theme.focusDark};`,
    `--risco-voz:${theme.voiceStrike};`,
    `--acento-trama:${theme.clearSpaceHatch};`,
    `--ft:${headingFamily};`,
    `--fc:${bodyFamily};`,
    `--fw-tit:${headingWeight};`,
    "--s1:8px;--s2:16px;--s3:24px;--s4:40px;--s5:64px;--s6:96px;--raio:14px;",
    "}",
  ].join("");
}

/**
 * Monta todas as seções do guia da marca, omitindo páginas sem dados.
 *
 * @param {object} data Dados carregados por loadBrandData().
 * @param {object} theme Tema derivado por deriveTheme().
 * @param {Array<{ usage: string, format: string, fileName: string }>} downloadableFiles Lista de arquivos disponíveis para download.
 * @returns {{ sections: Array<object>, navLogoHtml: string }}
 */
export function buildGuideSections(data, theme, downloadableFiles) {
  const { guide, palette, resolvedColors, logos, hasSymbol, fonts } = data;
  const brandName = guide.name;
  let svgCounter = 0;

  const nextPrefix = (tag) => {
    svgCounter += 1;
    return `bfg_${tag}_${svgCounter}_`;
  };

  const inlineSvg = (asset, tag, { ariaLabel = "", decorative = false } = {}) => {
    if (!asset?.content) return "";
    return prepareInlineSvg(asset.content, {
      prefix: nextPrefix(tag),
      ariaLabel,
      decorative,
      label: asset.file,
    });
  };

  const primaryLightLogo = logos.logoLight ?? logos.iconLight ?? logos.icon;
  const primaryDarkLogo =
    logos.logoDark ?? logos.iconDark ?? logos.logoLight ?? logos.icon;
  const primaryIcon = logos.icon ?? logos.iconLight ?? logos.iconDark;

  const sections = [];
  const add = (section) => sections.push(section);

  // 1. Capa
  const coverLogoHtml = primaryDarkLogo
    ? `<div class="capa-logo">${inlineSvg(primaryDarkLogo, "capa_logo", {
        ariaLabel: `Logo de ${brandName}`,
      })}</div>`
    : `<div class="capa-logo"><span style="font-family:var(--ft);font-weight:var(--fw-tit);font-size:var(--h3)">${escapeHtml(brandName)}</span></div>`;

  const coverDecorAsset = logos.iconDark ?? logos.icon ?? logos.iconLight;
  const coverDecorHtml =
    hasSymbol && coverDecorAsset
      ? `<div class="capa-b">${inlineSvg(coverDecorAsset, "capa_bg", {
          decorative: true,
        })}</div>`
      : "";

  const summaryHtml = guide.summary?.trim()
    ? `<p class="lede">${escapeHtml(guide.summary)}</p>`
    : "";

  add({
    id: "capa",
    footerTitle: "",
    className: `escuro capa${hasSymbol ? "" : " sem-simbolo"}`,
    html: `${coverLogoHtml}<h1>Guia da marca</h1>${summaryHtml}${coverDecorHtml}`,
  });

  // 2. Promessa
  if (guide.promise?.trim()) {
    add({
      id: "essencia",
      footerTitle: "Promessa",
      className: "acento essencia",
      html: `<p class="promessa">${escapeHtml(guide.promise)}</p>`,
    });
  }

  // 3. Missão e visão
  const hasMission = Boolean(guide.mission?.trim());
  const hasVision = Boolean(guide.vision?.trim());
  if (hasMission || hasVision) {
    const blocks = [];
    if (hasMission) {
      blocks.push(
        `<div><h2>Missão</h2><p>${escapeHtml(guide.mission)}</p></div>`,
      );
    }
    if (hasVision) {
      blocks.push(
        `<div><h2>Visão</h2><p>${escapeHtml(guide.vision)}</p></div>`,
      );
    }
    add({
      id: "missao",
      footerTitle:
        hasMission && hasVision
          ? "Missão e visão"
          : hasMission
            ? "Missão"
            : "Visão",
      className: `claro missao${blocks.length === 1 ? " uma-coluna" : ""}`,
      html: blocks.join(""),
    });
  }

  // 4. Valores
  if (Array.isArray(guide.values) && guide.values.length > 0) {
    const countWord = COUNT_WORDS.get(guide.values.length);
    const heading = countWord ? `${countWord} valores` : "Valores";
    const items = guide.values
      .map(
        (item) =>
          `<div><dt>${escapeHtml(item.name)}</dt><dd>${escapeHtml(item.text)}</dd></div>`,
      )
      .join("");
    add({
      id: "valores",
      footerTitle: "Valores",
      className: "suave valores",
      html: `<h2>${escapeHtml(heading)}</h2><dl>${items}</dl>`,
    });
  }

  // 5. Logo principal
  const logoPanels = [];
  if (logos.logoLight) {
    logoPanels.push({
      bg: theme.paper,
      fg: theme.ink,
      html: `<div class="meio" style="background:${theme.paper};color:${theme.ink}">${inlineSvg(
        logos.logoLight,
        "logo_claro",
        { ariaLabel: `Logo de ${brandName} em fundo claro` },
      )}<p>Em fundo claro</p></div>`,
    });
  }
  if (logos.logoDark) {
    logoPanels.push({
      bg: theme.darkSurface,
      fg: theme.lightText,
      html: `<div class="meio" style="background:${theme.darkSurface};color:${theme.lightText}">${inlineSvg(
        logos.logoDark,
        "logo_escuro",
        { ariaLabel: `Logo de ${brandName} em fundo escuro` },
      )}<p>Em fundo escuro</p></div>`,
    });
  }
  if (logoPanels.length > 0) {
    add({
      id: "logo",
      navLabel: "Logo",
      footerTitle: "Logo",
      className: `logo${logoPanels.length === 1 ? " uma-metade" : ""}`,
      html: `<h2 class="so-leitor">Logo principal</h2>${logoPanels.map((p) => p.html).join("")}`,
      footerColors: {
        left: logoPanels[0].fg,
        right: logoPanels[logoPanels.length - 1].fg,
      },
    });
  }

  // 6. Versões do logo (somente quando há símbolo)
  if (hasSymbol) {
    const versionCards = [];
    if (logos.icon) {
      versionCards.push(
        `<figure><div style="background:${theme.secondarySurface}">${inlineSvg(
          logos.icon,
          "ver_placa",
          { ariaLabel: `Ícone de ${brandName} com placa` },
        )}</div><figcaption><b>Com placa</b>Avatar, aplicativo e fundo colorido</figcaption></figure>`,
      );
    }
    if (logos.iconLight) {
      versionCards.push(
        `<figure><div style="background:${theme.soft}">${inlineSvg(
          logos.iconLight,
          "ver_claro",
          { ariaLabel: `Ícone de ${brandName} para fundo claro` },
        )}</div><figcaption><b>Fundo claro</b>Papel e páginas claras</figcaption></figure>`,
      );
    }
    if (logos.iconDark) {
      versionCards.push(
        `<figure><div style="background:${theme.darkSurface}">${inlineSvg(
          logos.iconDark,
          "ver_escuro",
          { ariaLabel: `Ícone de ${brandName} para fundo escuro` },
        )}</div><figcaption><b>Fundo escuro</b>Vídeo e modo escuro</figcaption></figure>`,
      );
    }
    if (versionCards.length > 0) {
      const gridModifier =
        versionCards.length === 1
          ? " uma-versao"
          : versionCards.length === 2
            ? " duas-versoes"
            : "";
      add({
        id: "versoes",
        footerTitle: "Versões do logo",
        className: "claro versoes",
        html: `<h2>Escolha a versão pelo fundo</h2><div class="vers${gridModifier}">${versionCards.join("")}</div>`,
      });
    }
  }

  // 7. Espaço livre
  const clearSpaceAsset = hasSymbol ? primaryIcon : primaryLightLogo;
  if (guide.logo?.clearSpace?.trim() && clearSpaceAsset) {
    add({
      id: "espaco",
      footerTitle: "Espaço livre",
      className: "suave espaco",
      html: `<div><h2>Deixe o logo respirar</h2><p>${escapeHtml(guide.logo.clearSpace)}</p></div><div class="livre${hasSymbol ? "" : " livre-wordmark"}"><div>${inlineSvg(
        clearSpaceAsset,
        "espaco",
        { ariaLabel: `Área de proteção do logo de ${brandName}` },
      )}</div></div>`,
    });
  }

  // 8. Tamanho mínimo
  const minItems = [];
  if (hasSymbol && primaryIcon && guide.logo?.minIcon?.trim()) {
    const iconPx = Math.min(Math.max(parsePixels(guide.logo.minIcon, 24), 16), 96);
    minItems.push(
      `<div><span style="width:${iconPx}px">${inlineSvg(primaryIcon, "min_icone", {
        ariaLabel: `Ícone de ${brandName} no tamanho mínimo`,
      })}</span><p><b>${escapeHtml(guide.logo.minIcon)}</b>Menor tamanho do ícone</p></div>`,
    );
  }
  if (primaryLightLogo && guide.logo?.minLogo?.trim()) {
    const logoPx = Math.min(Math.max(parsePixels(guide.logo.minLogo, 120), 64), 260);
    minItems.push(
      `<div><span style="width:${logoPx}px">${inlineSvg(primaryLightLogo, "min_logo", {
        ariaLabel: `Logo de ${brandName} no tamanho mínimo`,
      })}</span><p><b>${escapeHtml(guide.logo.minLogo)}</b>Menor largura do logo com o nome</p></div>`,
    );
  }
  if (minItems.length > 0) {
    add({
      id: "tamanho",
      footerTitle: "Tamanho mínimo",
      className: "claro tamanho",
      html: `<h2>O menor tamanho que ainda se lê</h2><div class="mins">${minItems.join("")}</div>`,
    });
  }

  // 9. Usos errados (única página que aplica distorções/troca de cor de demonstração)
  if (primaryLightLogo) {
    const wrongCard = (inner, caption, extraClass = "") =>
      `<figure${extraClass ? ` class="${extraClass}"` : ""}><div>${inner}</div><figcaption>${escapeHtml(caption)}</figcaption></figure>`;

    const cards = [
      wrongCard(
        `<i style="transform:rotate(-14deg)">${inlineSvg(primaryLightLogo, "erro_girar", { ariaLabel: "Exemplo incorreto: logo girado" })}</i>`,
        "Girar",
      ),
      wrongCard(
        `<i style="transform:scale(1.15,0.55)">${inlineSvg(primaryLightLogo, "erro_esticar", { ariaLabel: "Exemplo incorreto: logo distorcido" })}</i>`,
        "Esticar ou achatar",
      ),
      wrongCard(
        `<i class="sombra">${inlineSvg(primaryLightLogo, "erro_sombra", { ariaLabel: "Exemplo incorreto: logo com sombra" })}</i>`,
        "Aplicar sombra",
      ),
      wrongCard(
        `<i>${createWrongColorSvg(primaryLightLogo.content, theme, nextPrefix("erro_cor"), "Exemplo incorreto: logo com cores trocadas")}</i>`,
        "Trocar as cores",
      ),
      wrongCard(
        `<i>${inlineSvg(primaryLightLogo, "erro_fundo", { ariaLabel: "Exemplo incorreto: versão clara em fundo escuro" })}</i>`,
        "Usar a versão errada para o fundo",
        "erro-fundo",
      ),
      wrongCard(
        `<i class="contorno">${inlineSvg(primaryLightLogo, "erro_contorno", { ariaLabel: "Exemplo incorreto: logo com contorno" })}</i>`,
        "Criar contorno",
      ),
    ];

    add({
      id: "erros",
      footerTitle: "Usos errados",
      className: "suave erros",
      html: `<h2>O que não fazer com o logo</h2><div class="grade">${cards.join("")}</div>`,
    });
  }

  // 10. Cores principais (mosaico adaptativo)
  if (resolvedColors.length > 0) {
    const count = resolvedColors.length;
    const gridClass = count <= 5 ? `qtd-${count}` : "qtd-multi";
    const swatches = resolvedColors.map((item, index) => {
      const fg = pickReadableColor(
        item.hex,
        [theme.ink, theme.lightText, "#111111", "#FFFFFF"],
        4.5,
      );
      const rgb = hexToRgb(item.hex).join(", ");
      return {
        bg: item.hex,
        fg,
        html: `<button type="button" class="cor c${index + 1}" style="background:${item.hex};color:${fg}" data-hex="${item.hex}"><b>${escapeHtml(item.name)}</b><span class="uso">${escapeHtml(item.use)}</span><span class="cod">${escapeHtml(item.hex)}<br>RGB ${rgb}</span></button>`,
      };
    });

    const bottomLeftSwatch = swatches[0];
    const bottomRightSwatch = swatches[swatches.length - 1];

    add({
      id: "cores",
      navLabel: "Cores",
      footerTitle: "Cores",
      className: "cores",
      html: `<h2 class="so-leitor">Cores principais</h2><div class="mosaico ${gridClass}">${swatches.map((s) => s.html).join("")}</div>`,
      footerColors: {
        left: bottomLeftSwatch.fg,
        right: bottomRightSwatch.fg,
      },
    });
  }

  // 11. Escalas de tons
  const familyKeys = Object.keys(palette.families ?? {}).filter(
    (key) => Object.keys(palette.families[key] ?? {}).length > 0,
  );
  if (familyKeys.length > 0) {
    const scalesHtml = familyKeys
      .map((familyKey) => {
        const entries = Object.entries(palette.families[familyKey]).sort(
          ([a], [b]) => Number(a) - Number(b),
        );
        const label =
          guide.scaleNames?.[familyKey] ??
          DEFAULT_SCALE_NAMES[familyKey] ??
          familyKey;
        const buttons = entries
          .map(([step, hex]) => {
            const fg = pickReadableColor(
              hex,
              [theme.ink, theme.lightText, "#111111", "#FFFFFF"],
              4.5,
            );
            return `<button type="button" data-hex="${escapeHtml(hex)}" style="background:${escapeHtml(hex)};color:${fg}"><b>${escapeHtml(step)}</b><span>${escapeHtml(hex)}</span></button>`;
          })
          .join("");
        return `<div class="escala"><h3>${escapeHtml(label)}</h3><div style="--cols:${entries.length}">${buttons}</div></div>`;
      })
      .join("");

    add({
      id: "escalas",
      footerTitle: "Tons",
      className: "claro escalas",
      html: `<h2>Tons para telas e documentos</h2><div class="esc">${scalesHtml}</div>`,
    });
  }

  // 12. Combinações de contraste
  const contrastPairs = buildContrastPairs(palette, theme);
  if (contrastPairs.length > 0) {
    const pairsHtml = contrastPairs
      .map(
        (pair) =>
          `<div class="par" style="background:${pair.bg};color:${pair.fg}"><b>${escapeHtml(pair.label)}</b><span>${escapeHtml(formatRatio(pair.ratio))}</span></div>`,
      )
      .join("");
    add({
      id: "contraste",
      footerTitle: "Combinações",
      className: "suave contraste",
      html: `<h2>Combinações que dão leitura</h2><div class="pares">${pairsHtml}</div>`,
    });
  }

  // 13 e 14. Tipografia (títulos e texto)
  const renderFontSection = (id, family, surfaceClass, useText, navLabel) => {
    const weightsHtml = family.weights
      .map(
        (weight) =>
          `<span style="font-weight:${weight}">${escapeHtml(weightLabel(weight))}</span>`,
      )
      .join("");
    const useHtml = useText ? `<p>${escapeHtml(useText)}</p>` : "";
    add({
      id,
      navLabel,
      footerTitle: family.name,
      className: `${surfaceClass} letra`,
      html: `<div><span class="ex">Aa</span></div><div><h2>${escapeHtml(family.name)}</h2>${useHtml}<p class="pesos">${weightsHtml}</p><p class="abc">ABCDEFGHIJKLM nopqrstuvwxyz ãçéõü 0123456789 R$&nbsp;1.250,90</p></div>`,
    });
  };

  if (fonts.heading) {
    renderFontSection(
      "letras",
      fonts.heading,
      "secundaria f-tit",
      guide.typography?.headingUse || "Títulos, chamadas e destaques.",
      "Tipografia",
    );
  }
  if (
    fonts.body &&
    (!fonts.heading ||
      fonts.body.name !== fonts.heading.name ||
      guide.typography?.bodyUse)
  ) {
    renderFontSection(
      "letras-texto",
      fonts.body,
      "claro f-txt",
      guide.typography?.bodyUse || "Texto corrido, interface e dados.",
      fonts.heading ? undefined : "Tipografia",
    );
  }

  // 15. Hierarquia dos textos
  const hierarchy = guide.typography?.hierarchy ?? [];
  if (hierarchy.length > 0) {
    const rows = hierarchy
      .map((item) => {
        const cls = item.role === "heading" ? "tit" : "";
        return `<div><p><b>${escapeHtml(item.label)}</b>${escapeHtml(item.size)} px</p><p class="${cls}" style="--z:${Number(item.size)}">${escapeHtml(item.text)}</p></div>`;
      })
      .join("");
    add({
      id: "hierarquia",
      footerTitle: "Hierarquia",
      className: "suave hierarquia",
      html: `<h2 class="so-leitor">Hierarquia dos textos</h2>${rows}`,
    });
  }

  // 16. Voz
  const avoidList = guide.voice?.avoid ?? [];
  const preferList = guide.voice?.prefer ?? [];
  if (avoidList.length > 0 || preferList.length > 0) {
    const avoidHtml = avoidList
      .map((line) => `<p>${escapeHtml(line)}</p>`)
      .join("");
    const preferHtml = preferList
      .map((line) => `<p>${escapeHtml(line)}</p>`)
      .join("");
    add({
      id: "voz",
      navLabel: "Voz",
      footerTitle: "Voz",
      className: "escuro voz",
      html: `<h2 class="so-leitor">Voz</h2><div class="falas"><div><h3>Evite</h3>${avoidHtml}</div><div><h3>Prefira</h3>${preferHtml}</div></div>`,
    });
  }

  // 17. Tom por situação
  if (Array.isArray(guide.tones) && guide.tones.length > 0) {
    const items = guide.tones
      .map(
        (item) =>
          `<div><dt>${escapeHtml(item.situation)}</dt><dd>${escapeHtml(item.tone)}</dd></div>`,
      )
      .join("");
    add({
      id: "tons",
      footerTitle: "Tom por situação",
      className: "claro valores",
      html: `<h2>O tom muda com a situação</h2><dl>${items}</dl>`,
    });
  }

  // 18. Ponto de extensão para peças de exemplo por canal (lote 3)
  const extraPieceSections = buildPieceSections({
    data,
    theme,
    inlineSvg,
    escapeHtml,
  });
  for (const pieceSection of extraPieceSections) {
    if (pieceSection?.id && pieceSection?.html) {
      add(pieceSection);
    }
  }

  // 19. Arquivos
  if (downloadableFiles.length > 0) {
    const rows = downloadableFiles
      .map(
        (file) =>
          `<tr><td>${escapeHtml(file.usage)}</td><td>${escapeHtml(file.format)}</td><td><a href="arquivos/${encodeURI(file.fileName)}" download>${escapeHtml(file.fileName)}</a></td></tr>`,
      )
      .join("");
    add({
      id: "arquivos",
      navLabel: "Arquivos",
      footerTitle: "Arquivos",
      className: "acento arquivos",
      html: `<h2>Qual arquivo usar</h2><table><thead><tr><th>Para usar em</th><th>Formato</th><th>Arquivo</th></tr></thead><tbody>${rows}</tbody></table>`,
    });
  }

  const navLogoRatio = primaryLightLogo
    ? getSvgAspectRatio(primaryLightLogo.content) ?? 0
    : 0;
  const isLongNavLogo = hasSymbol && navLogoRatio > 6;
  const navSymbolAsset = logos.iconLight ?? logos.icon ?? logos.iconDark;

  const navLogoHtml = primaryLightLogo
    ? isLongNavLogo && navSymbolAsset
      ? `<span class="nav-logo-cheio">${inlineSvg(primaryLightLogo, "nav_logo", {
          ariaLabel: `Início do guia de ${brandName}`,
        })}</span><span class="nav-logo-simb">${inlineSvg(navSymbolAsset, "nav_simb", {
          ariaLabel: `Início do guia de ${brandName}`,
        })}</span>`
      : inlineSvg(primaryLightLogo, "nav_logo", {
          ariaLabel: `Início do guia de ${brandName}`,
        })
    : `<span style="font-family:var(--ft);font-weight:var(--fw-tit);color:var(--tinta)">${escapeHtml(brandName)}</span>`;

  return { sections, navLogoHtml, isLongNavLogo };
}

/**
 * Renderiza o documento HTML completo para o modo web ou pdf.
 *
 * @param {{
 *   mode: "web" | "pdf",
 *   brandName: string,
 *   draft: boolean,
 *   hasPdfDownload: boolean,
 *   theme: object,
 *   fonts: { heading: object | null, body: object | null },
 *   css: string,
 *   sections: Array<object>,
 *   navLogoHtml: string,
 * }} params Parâmetros de renderização.
 * @returns {string}
 */
export function renderGuideDocument({
  mode,
  brandName,
  draft,
  hasPdfDownload,
  theme,
  fonts,
  css,
  sections,
  navLogoHtml,
}) {
  const titlePrefix = draft ? "Rascunho — Guia da marca" : "Guia da marca";
  const pageTitle = `${titlePrefix} ${brandName}`;
  const fontFaceCss = buildFontFaceCss(fonts);
  const rootCss = buildRootVariables(theme, fonts);

  const navLinks = sections
    .filter((section) => section.navLabel)
    .map(
      (section) =>
        `<a href="#${escapeHtml(section.id)}">${escapeHtml(section.navLabel)}</a>`,
    )
    .join("");

  const downloadButton = hasPdfDownload
    ? `<a class="baixa" href="../brand-guide.pdf" download>Baixar PDF</a>`
    : "";

  const navLogoClass = navLogoHtml.includes("nav-logo-simb")
    ? ' class="nav-logo-longo"'
    : "";

  const headerHtml =
    mode === "web"
      ? `<header class="nav"><a href="#capa"${navLogoClass} aria-label="${escapeHtml(`Início do guia de ${brandName}`)}">${navLogoHtml}</a><nav aria-label="Seções do guia">${navLinks}</nav>${downloadButton}</header>`
      : "";

  const sectionsHtml = sections
    .map((section, index) => {
      const draftBadge = draft
        ? `<span class="selo-rascunho">Rascunho</span>`
        : "";
      let footerHtml = "";
      if (mode === "pdf" && index > 0) {
        const leftStyle = section.footerColors?.left
          ? ` style="color:${section.footerColors.left}"`
          : "";
        const rightStyle = section.footerColors?.right
          ? ` style="color:${section.footerColors.right}"`
          : "";
        footerHtml = `<footer><span${leftStyle}>${escapeHtml(section.footerTitle)}</span><span${rightStyle}>${index + 1}</span></footer>`;
      }
      return `<section id="${escapeHtml(section.id)}" class="${escapeHtml(section.className)}">${draftBadge}${section.html}${footerHtml}</section>`;
    })
    .join("");

  const dialogHtml =
    mode === "web"
      ? `<dialog id="visor-peca" class="visor-peca" aria-labelledby="visor-titulo"><div class="visor-topo"><div class="visor-meta"><b id="visor-titulo"></b><span id="visor-sub"></span></div><button type="button" class="visor-fechar" data-fechar-visor>Fechar</button></div><div class="visor-palco" id="visor-palco"></div></dialog>`
      : "";

  const copyScript =
    mode === "web"
      ? `<div id="aviso" role="status" aria-live="polite"></div>${dialogHtml}<script>document.querySelectorAll('[data-hex]').forEach((b)=>{b.addEventListener('click',async()=>{const h=b.dataset.hex;try{await navigator.clipboard.writeText(h);}catch{const t=document.createElement('textarea');t.value=h;document.body.append(t);t.select();document.execCommand('copy');t.remove();}const a=document.getElementById('aviso');a.textContent=h+' copiado';a.classList.add('on');clearTimeout(window.__bfgTimer);window.__bfgTimer=setTimeout(()=>a.classList.remove('on'),1600);});});const visor=document.getElementById('visor-peca');if(visor){const palco=document.getElementById('visor-palco');const tit=document.getElementById('visor-titulo');const sub=document.getElementById('visor-sub');let ultimoGatilho=null;document.querySelectorAll('.peca-gatilho').forEach((btn)=>{btn.addEventListener('click',()=>{const peca=btn.querySelector('.peca');if(!peca)return;ultimoGatilho=btn;const clone=peca.cloneNode(true);const fig=btn.closest('.peca-fig');if(fig&&fig.classList.contains('alta'))clone.dataset.orient='alta';palco.replaceChildren(clone);tit.textContent=btn.dataset.pecaTitulo||'';sub.textContent=[btn.dataset.pecaCanal,btn.dataset.pecaDim].filter(Boolean).join(', ');if(typeof visor.showModal==='function'){visor.showModal();}else{visor.setAttribute('open','');}});});visor.querySelector('[data-fechar-visor]')?.addEventListener('click',()=>visor.close());visor.addEventListener('click',(e)=>{if(e.target===visor)visor.close();});visor.addEventListener('close',()=>{if(ultimoGatilho)ultimoGatilho.focus();});}</script>`
      : "";

  return [
    "<!doctype html>",
    `<html lang="pt-BR" class="${mode}">`,
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="robots" content="noindex">',
    `<title>${escapeHtml(pageTitle)}</title>`,
    `<style>\n${rootCss}\n${fontFaceCss}\n${css}\n</style>`,
    "</head>",
    `<body>${headerHtml}<main>${sectionsHtml}</main>${copyScript}</body>`,
    "</html>",
    "",
  ].join("");
}
