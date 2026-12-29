/**
 * Cálculos de cor, luminância relativa, contraste WCAG e derivação adaptativa
 * das superfícies do guia da marca.
 *
 * Nunca assume degraus fixos para fundo ou texto: cada par é conferido por
 * contraste calculado (>= 4,5:1 para texto comum e >= 3:1 para texto grande
 * ou elementos gráficos).
 */

const FALLBACK_DARK = "#111111";
const FALLBACK_LIGHT = "#FFFFFF";

/**
 * Normaliza uma cor hexadecimal (#RGB ou #RRGGBB) para #RRGGBB em maiúsculas.
 *
 * @param {unknown} value Valor candidato.
 * @returns {string | null}
 */
export function normalizeHex(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const shortMatch = trimmed.match(/^#([0-9a-f]{3})$/i);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].split("");
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const fullMatch = trimmed.match(/^#([0-9a-f]{6})$/i);
  if (fullMatch) {
    return `#${fullMatch[1]}`.toUpperCase();
  }
  return null;
}

/**
 * Converte um hexadecimal #RRGGBB em tripla [r, g, b].
 *
 * @param {string} hex Cor hexadecimal válida.
 * @returns {[number, number, number]}
 */
export function hexToRgb(hex) {
  const normalized = normalizeHex(hex);
  if (!normalized) {
    throw new Error(`Cor hexadecimal inválida: ${hex}`);
  }
  return [
    parseInt(normalized.slice(1, 3), 16),
    parseInt(normalized.slice(3, 5), 16),
    parseInt(normalized.slice(5, 7), 16),
  ];
}

/**
 * Calcula a luminância relativa WCAG 2.x de uma cor hexadecimal.
 *
 * @param {string} hex Cor hexadecimal.
 * @returns {number} Luminância entre 0 e 1.
 */
export function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Calcula a razão de contraste WCAG entre duas cores hexadecimais.
 *
 * @param {string} hexA Primeira cor.
 * @param {string} hexB Segunda cor.
 * @returns {number} Razão entre 1 e 21.
 */
export function contrastRatio(hexA, hexB) {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Formata a razão de contraste no padrão editorial em pt-BR.
 *
 * @param {number} ratio Razão calculada.
 * @returns {string}
 */
export function formatRatio(ratio) {
  return `${ratio.toFixed(1).replace(".", ",")} para 1`;
}

/**
 * Calcula a saturação HSL aproximada (0 a 1) para distinguir tons cromáticos
 * de neutros.
 *
 * @param {string} hex Cor hexadecimal.
 * @returns {number}
 */
function saturation(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const lum = (max + min) / 2;
  const delta = max - min;
  return lum > 0.5 ? delta / (2 - max - min) : delta / (max + min);
}

/**
 * Escolhe a melhor cor de texto para um ou mais fundos, garantindo o contraste
 * mínimo solicitado. Quando nenhum candidato atinge o mínimo, usa o melhor
 * entre os candidatos e os extremos seguros (#111111 / #FFFFFF).
 *
 * @param {string | string[]} backgrounds Fundo único ou lista de fundos.
 * @param {Array<string | null | undefined>} candidates Cores candidatas em ordem de preferência.
 * @param {number} [minRatio=4.5] Contraste mínimo desejado.
 * @returns {string}
 */
export function pickReadableColor(backgrounds, candidates, minRatio = 4.5) {
  const bgList = (Array.isArray(backgrounds) ? backgrounds : [backgrounds])
    .map(normalizeHex)
    .filter(Boolean);
  const validCandidates = [
    ...new Set(candidates.map(normalizeHex).filter(Boolean)),
  ];

  const minContrastOnAll = (fg) =>
    Math.min(...bgList.map((bg) => contrastRatio(bg, fg)));

  for (const candidate of validCandidates) {
    if (minContrastOnAll(candidate) >= minRatio) {
      return candidate;
    }
  }

  const fallbacks = [...validCandidates, FALLBACK_DARK, FALLBACK_LIGHT];
  let best = FALLBACK_DARK;
  let bestScore = -1;
  for (const candidate of fallbacks) {
    const score = minContrastOnAll(candidate);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

/**
 * Resolve um token como "primary.950", "accent.500" ou "light.accent" dentro
 * de palette.json.
 *
 * @param {object} palette Objeto carregado de palette.json.
 * @param {string} token Caminho em dois níveis separado por ponto.
 * @returns {string | null}
 */
export function resolvePaletteToken(palette, token) {
  if (!palette || typeof token !== "string") return null;
  const parts = token.trim().split(".");
  if (parts.length !== 2) return null;
  const [group, key] = parts;

  if (palette.families?.[group]?.[key]) {
    return normalizeHex(palette.families[group][key]);
  }
  if (palette[group]?.[key]) {
    return normalizeHex(palette[group][key]);
  }
  return null;
}

/**
 * Coleta todas as cores hexadecimais válidas de uma família da paleta em ordem
 * de chave numérica.
 *
 * @param {Record<string, string> | undefined} family Mapa de degraus.
 * @returns {Array<{ step: string, hex: string, lum: number, sat: number }>}
 */
function familyEntries(family) {
  if (!family || typeof family !== "object") return [];
  return Object.entries(family)
    .map(([step, raw]) => {
      const hex = normalizeHex(raw);
      if (!hex) return null;
      return {
        step,
        hex,
        lum: relativeLuminance(hex),
        sat: saturation(hex),
      };
    })
    .filter(Boolean)
    .sort((a, b) => Number(a.step) - Number(b.step));
}

/**
 * Escolhe o tom escuro principal da marca com base na luminância real, nunca
 * assumindo que um degrau fixo (como 950) seja necessariamente escuro.
 *
 * @param {object} palette Paleta da marca.
 * @returns {string}
 */
function pickDarkSurface(palette) {
  const primary = familyEntries(palette.families?.primary);
  const accent = familyEntries(palette.families?.accent);
  const neutral = familyEntries(palette.families?.neutral);
  const allDarkCandidates = [
    ...primary.filter((c) => c.lum <= 0.12).sort((a, b) => a.lum - b.lum),
    normalizeHex(palette.dark?.background)
      ? { hex: normalizeHex(palette.dark.background), lum: relativeLuminance(palette.dark.background) }
      : null,
    ...neutral.filter((c) => c.lum <= 0.12).sort((a, b) => a.lum - b.lum),
    ...accent.filter((c) => c.lum <= 0.12).sort((a, b) => a.lum - b.lum),
  ].filter(Boolean);

  for (const candidate of allDarkCandidates) {
    if (contrastRatio(candidate.hex, FALLBACK_LIGHT) >= 7) {
      return candidate.hex;
    }
  }
  return FALLBACK_DARK;
}

/**
 * Escolhe uma cor cromática de superfície (destaque ou secundária) evitando
 * duplicar fundos já escolhidos e garantindo boa distinção visual.
 *
 * @param {Array<{ hex: string, lum: number, sat: number }>} pool Candidatos.
 * @param {string[]} avoid Cores a evitar.
 * @param {string} fallback Cor de reserva.
 * @returns {string}
 */
function pickChromaticSurface(pool, avoid, fallback) {
  const avoidSet = new Set(avoid.map(normalizeHex).filter(Boolean));
  const distinct = pool.filter((item) => !avoidSet.has(item.hex));
  const midtones = distinct.filter(
    (item) => item.lum >= 0.08 && item.lum <= 0.85 && item.sat >= 0.18,
  );
  if (midtones.length > 0) {
    midtones.sort((a, b) => {
      const scoreA = a.sat - Math.abs(a.lum - 0.35) * 0.4;
      const scoreB = b.sat - Math.abs(b.lum - 0.35) * 0.4;
      return scoreB - scoreA;
    });
    return midtones[0].hex;
  }
  if (distinct.length > 0) {
    return distinct[Math.floor(distinct.length / 2)].hex;
  }
  return fallback;
}

/**
 * Deriva todas as cores semânticas do guia a partir de palette.json, com
 * contraste WCAG verificado em cada par de superfície e texto.
 *
 * @param {object} palette Paleta da marca.
 * @returns {object} Tema resolvido com todas as variáveis CSS do guia.
 */
export function deriveTheme(palette) {
  const primary = familyEntries(palette.families?.primary);
  const accent = familyEntries(palette.families?.accent);
  const neutral = familyEntries(palette.families?.neutral);
  const allEntries = [...primary, ...accent, ...neutral];

  const lightBgCandidate = normalizeHex(palette.light?.background);
  const paper =
    lightBgCandidate && relativeLuminance(lightBgCandidate) >= 0.78
      ? lightBgCandidate
      : FALLBACK_LIGHT;

  const lightSurfaceCandidate = normalizeHex(palette.light?.surface);
  const lightestNeutral = neutral.find(
    (c) => c.lum >= 0.75 && c.hex !== paper,
  )?.hex;
  const soft =
    lightSurfaceCandidate && relativeLuminance(lightSurfaceCandidate) >= 0.75
      ? lightSurfaceCandidate
      : lightestNeutral ?? "#F4F4F5";

  const darkSurface = pickDarkSurface(palette);

  const ink = pickReadableColor(
    [paper, soft],
    [
      palette.light?.text,
      ...neutral.slice().reverse().map((c) => c.hex),
      ...primary.slice().reverse().map((c) => c.hex),
      darkSurface,
    ],
    7,
  );

  const inkMuted = pickReadableColor(
    [paper, soft],
    [
      palette.light?.textMuted,
      ...neutral.slice().reverse().map((c) => c.hex),
      ink,
    ],
    4.5,
  );

  const lightText = pickReadableColor(
    darkSurface,
    [
      palette.dark?.text,
      ...neutral.map((c) => c.hex),
      paper,
    ],
    7,
  );

  const lightMuted = pickReadableColor(
    darkSurface,
    [
      palette.dark?.textMuted,
      ...neutral.map((c) => c.hex),
      lightText,
    ],
    4.5,
  );

  const projectHex = normalizeHex(palette.projectColor?.hex);
  const accentPool = accent.length > 0 ? accent : primary;
  const accentSurface =
    projectHex &&
    projectHex !== paper &&
    projectHex !== darkSurface &&
    saturation(projectHex) >= 0.15
      ? projectHex
      : pickChromaticSurface(accentPool, [paper, soft, darkSurface], darkSurface);

  const onAccent = pickReadableColor(
    accentSurface,
    [ink, lightText, FALLBACK_DARK, FALLBACK_LIGHT],
    4.5,
  );

  const secondaryPool = primary.length > 0 ? primary : accent;
  const secondarySurface = pickChromaticSurface(
    secondaryPool,
    [paper, soft, darkSurface, accentSurface],
    soft,
  );

  const onSecondary = pickReadableColor(
    secondarySurface,
    [ink, lightText, FALLBACK_DARK, FALLBACK_LIGHT],
    4.5,
  );

  const border =
    normalizeHex(palette.light?.border) ??
    neutral.find((c) => c.lum >= 0.45 && c.lum <= 0.85)?.hex ??
    "#D4D4D8";

  const focusLight = pickReadableColor(
    [paper, soft],
    [
      palette.light?.focus,
      palette.light?.accent,
      ...primary.slice().reverse().map((c) => c.hex),
      ...accent.slice().reverse().map((c) => c.hex),
      ink,
    ],
    4.5,
  );

  const onFocusLight = pickReadableColor(
    focusLight,
    [lightText, ink, FALLBACK_LIGHT, FALLBACK_DARK],
    4.5,
  );

  const focusDark = pickReadableColor(
    darkSurface,
    [
      palette.dark?.focus,
      palette.dark?.accent,
      ...primary.map((c) => c.hex),
      ...accent.map((c) => c.hex),
      lightText,
    ],
    4.5,
  );

  const voiceStrike = pickReadableColor(
    darkSurface,
    [
      accentSurface,
      palette.dark?.accent,
      ...accent.map((c) => c.hex),
      focusDark,
      lightMuted,
    ],
    3,
  );

  const clearSpaceHatch = pickReadableColor(
    soft,
    [
      accentSurface,
      palette.light?.accent,
      focusLight,
      ...accent.slice().reverse().map((c) => c.hex),
      ...primary.slice().reverse().map((c) => c.hex),
      ink,
    ],
    3,
  );

  const wrongColors = [
    pickReadableColor(
      paper,
      ["#1D4ED8", "#047857", "#7C3AED", "#B45309"].filter(
        (hex) => hex !== accentSurface && hex !== secondarySurface && hex !== darkSurface,
      ),
      3,
    ),
    pickReadableColor(
      paper,
      ["#047857", "#B45309", "#1D4ED8", "#BE185D"].filter(
        (hex) => hex !== accentSurface && hex !== secondarySurface && hex !== darkSurface,
      ),
      3,
    ),
  ];

  return {
    paper,
    soft,
    ink,
    inkMuted,
    border,
    darkSurface,
    lightText,
    lightMuted,
    accentSurface,
    onAccent,
    secondarySurface,
    onSecondary,
    focusLight,
    onFocusLight,
    focusDark,
    voiceStrike,
    clearSpaceHatch,
    wrongColors,
    hasDistinctAccent: accentSurface !== darkSurface && accentSurface !== soft,
    hasDistinctSecondary:
      secondarySurface !== darkSurface &&
      secondarySurface !== soft &&
      secondarySurface !== accentSurface,
    allEntriesCount: allEntries.length,
  };
}

/**
 * Monta até seis pares de contraste verificados (>= 4,5:1) para a página de
 * combinações do guia.
 *
 * @param {object} palette Paleta da marca.
 * @param {object} theme Tema derivado por deriveTheme().
 * @returns {Array<{ bg: string, fg: string, label: string, ratio: number }>}
 */
export function buildContrastPairs(palette, theme) {
  const accentOnLight = pickReadableColor(
    theme.paper,
    [
      palette.light?.accent,
      theme.focusLight,
      theme.accentSurface,
      theme.ink,
    ],
    4.5,
  );

  const accentOnDark = pickReadableColor(
    theme.darkSurface,
    [
      palette.dark?.accent,
      theme.focusDark,
      theme.accentSurface,
      theme.lightText,
    ],
    4.5,
  );

  const candidates = [
    { bg: theme.paper, fg: theme.ink, label: "Texto principal" },
    { bg: theme.paper, fg: accentOnLight, label: "Destaque no claro" },
    {
      bg: theme.secondarySurface,
      fg: theme.onSecondary,
      label: "Texto sobre cor secundária",
    },
    { bg: theme.darkSurface, fg: theme.lightText, label: "Texto no escuro" },
    { bg: theme.darkSurface, fg: accentOnDark, label: "Destaque no escuro" },
    {
      bg: theme.accentSurface,
      fg: theme.onAccent,
      label: "Texto sobre cor de destaque",
    },
  ];

  const seen = new Set();
  const pairs = [];
  for (const item of candidates) {
    const key = `${item.bg}|${item.fg}`;
    if (seen.has(key)) continue;
    const ratio = contrastRatio(item.bg, item.fg);
    if (ratio >= 4.5) {
      seen.add(key);
      pairs.push({ ...item, ratio });
    }
  }
  return pairs;
}
