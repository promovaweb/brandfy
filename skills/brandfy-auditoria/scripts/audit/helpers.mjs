/**
 * Funções puras da auditoria: cores, contraste, marcadores de texto de
 * modelo, contatos de exemplo e leitura de fontes citadas em SVG, CSS e JSON.
 *
 * Nenhuma função aqui lê arquivos. Quem chama passa o texto já lido, o que
 * facilita testar cada regra plantando o problema em memória.
 */

/**
 * Marcadores que mostram campo ainda por preencher ou texto de modelo.
 * A ordem importa: o primeiro padrão que casar dá o nome usado no relatório.
 */
export const MARKER_PATTERNS = [
  { label: "{{...}}", pattern: /\{\{[^}\n]+\}\}/u },
  { label: "FOTO_OU_OBJETO", pattern: /FOTO_OU_OBJETO/u },
  { label: "ÍCONE OU FOTO", pattern: /ÍCONE OU FOTO/u },
  { label: "lorem ipsum", pattern: /lorem\s+ipsum/iu },
  { label: "Pendente", pattern: /\bPendente\b/u },
];

/** Contatos de exemplo que as peças usam de propósito até a troca pela pessoa. */
export const EXAMPLE_CONTACTS = [
  "Seu nome",
  "seuemail@suaempresa.com",
  "suaempresa.com",
];

/** Fontes que o sistema operacional já traz e que sempre podem acompanhar a fonte da marca. */
export const SYSTEM_FALLBACK_FONTS = new Set(
  [
    "system-ui",
    "-apple-system",
    "blinkmacsystemfont",
    "sans-serif",
    "serif",
    "monospace",
    "cursive",
    "fantasy",
    "ui-sans-serif",
    "ui-serif",
    "ui-monospace",
    "arial",
    "helvetica",
    "helvetica neue",
    "georgia",
    "times new roman",
    "times",
    "courier new",
    "courier",
    "segoe ui",
    "roboto",
    "inherit",
    "initial",
    "unset",
    "marca titulo",
    "marca texto",
  ].map((name) => name.toLowerCase()),
);

/**
 * Normaliza uma cor hexadecimal (#RGB, #RRGGBB ou #RRGGBBAA) para #RRGGBB
 * em maiúsculas. Devolve null quando o valor não é cor hexadecimal.
 *
 * @param {unknown} value Valor candidato.
 * @returns {string | null}
 */
export function normalizeHex(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const short = trimmed.match(/^#([0-9a-f]{3})$/i);
  if (short) {
    const [r, g, b] = short[1].split("");
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const full = trimmed.match(/^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i);
  return full ? `#${full[1]}`.toUpperCase() : null;
}

/**
 * Extrai todas as cores hexadecimais de um texto, já normalizadas e sem repetir.
 *
 * @param {string} source Texto de SVG, HTML, CSS ou Markdown.
 * @returns {string[]} Cores no formato #RRGGBB.
 */
export function extractHexColors(source) {
  const found = new Set();
  for (const match of String(source ?? "").matchAll(
    /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b/gi,
  )) {
    const hex = normalizeHex(match[0]);
    if (hex) found.add(hex);
  }
  return [...found];
}

/**
 * Converte #RRGGBB em tripla [r, g, b].
 *
 * @param {string} hex Cor válida.
 * @returns {[number, number, number]}
 */
export function hexToRgb(hex) {
  const normalized = normalizeHex(hex);
  if (!normalized) throw new Error(`Cor hexadecimal inválida: ${hex}`);
  return [
    parseInt(normalized.slice(1, 3), 16),
    parseInt(normalized.slice(3, 5), 16),
    parseInt(normalized.slice(5, 7), 16),
  ];
}

/**
 * Calcula a luminância relativa WCAG de uma cor.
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
 * Calcula o contraste WCAG entre duas cores.
 *
 * @param {string} hexA Primeira cor.
 * @param {string} hexB Segunda cor.
 * @returns {number} Razão entre 1 e 21.
 */
export function contrastRatio(hexA, hexB) {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  return (Math.max(lumA, lumB) + 0.05) / (Math.min(lumA, lumB) + 0.05);
}

/**
 * Formata a razão de contraste em pt-BR, por exemplo "3,2 para 1".
 *
 * @param {number} ratio Razão calculada.
 * @returns {string}
 */
export function formatRatio(ratio) {
  return `${ratio.toFixed(1).replace(".", ",")} para 1`;
}

/**
 * Diz quais marcadores de texto de modelo aparecem num texto.
 *
 * @param {string} source Texto lido.
 * @returns {string[]} Nomes dos marcadores encontrados, sem repetir.
 */
export function findMarkers(source) {
  const text = String(source ?? "");
  return MARKER_PATTERNS.filter(({ pattern }) => pattern.test(text)).map(
    ({ label }) => label,
  );
}

/**
 * Diz se um valor de campo está vazio ou com texto por preencher.
 * Vale para texto, número convertido e listas contadas pelo chamador.
 *
 * @param {unknown} value Valor do campo.
 * @returns {boolean}
 */
export function isPendingValue(value) {
  if (value === undefined || value === null) return true;
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return MARKER_PATTERNS.some(({ pattern }) => pattern.test(trimmed));
}

/**
 * Diz quais contatos de exemplo aparecem num texto.
 *
 * @param {string} source Texto lido.
 * @returns {string[]} Contatos encontrados, sem repetir.
 */
export function findExampleContacts(source) {
  const text = String(source ?? "");
  return EXAMPLE_CONTACTS.filter((contact) => text.includes(contact));
}

/**
 * Extrai os nomes de família citados em declarações font-family de CSS,
 * atributos font-family de SVG e chaves de fonte em JSON.
 *
 * @param {string} source Texto de SVG, CSS, HTML ou JSON.
 * @returns {string[]} Famílias citadas, sem repetir e na ordem em que aparecem.
 */
export function extractFontFamilies(source) {
  const text = String(source ?? "");
  const families = [];
  const addStack = (stack) => {
    for (const part of String(stack ?? "").split(",")) {
      const name = part.trim().replace(/^["']|["']$/g, "").trim();
      if (name && !families.includes(name)) families.push(name);
    }
  };

  for (const match of text.matchAll(/font-family\s*[:=]\s*["']?([^;"'}<]+)/gi)) {
    addStack(match[1]);
  }
  for (const match of text.matchAll(
    /"fontFamily"\s*:\s*(?:"([^"]+)"|\{\s*"[^"]+"\s*:\s*"([^"]+)")/gi,
  )) {
    addStack(match[1] ?? match[2] ?? "");
  }
  for (const match of text.matchAll(/fontFamily\s*[:=]\s*["']([^"']+)["']/g)) {
    addStack(match[1]);
  }
  return families;
}

/**
 * Resolve um token como primary.950 ou light.accent dentro da paleta.
 *
 * @param {object} palette Paleta lida de palette.json.
 * @param {string} token Token citado no guia.
 * @returns {string | null} Cor normalizada ou null quando o token não existe.
 */
export function resolvePaletteToken(palette, token) {
  if (!palette || typeof token !== "string") return null;
  const [group, key] = token.trim().split(".");
  if (!group || !key) return null;
  return (
    normalizeHex(palette.families?.[group]?.[key]) ??
    normalizeHex(palette[group]?.[key])
  );
}

/**
 * Coleta todas as cores hexadecimais guardadas num objeto JSON, como a
 * paleta inteira (famílias, temas claro e escuro e cor do projeto).
 *
 * @param {unknown} value Objeto, lista ou texto.
 * @param {Set<string>} [found] Acumulador interno.
 * @returns {Set<string>} Cores normalizadas.
 */
export function collectHexColors(value, found = new Set()) {
  if (typeof value === "string") {
    for (const hex of extractHexColors(value)) found.add(hex);
  } else if (Array.isArray(value)) {
    for (const item of value) collectHexColors(item, found);
  } else if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectHexColors(item, found);
  }
  return found;
}
