/**
 * Gera uma página HTML autônoma e um JSON com opções tipográficas para a marca.
 *
 * Baixa o arquivo TTF de cada título do catálogo no Google Fonts, converte o
 * nome da marca e o nome da fonte em curvas SVG com opentype.js e incorpora o
 * WOFF2 da fonte de texto em data URI para exibição fiel sem dependência
 * externa.
 *
 * Rede: envia ao Google Fonts apenas o nome da família e o peso, nunca o nome
 * da marca.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { fetchWithRetry, mapLimit } from "./network.mjs";
import * as opentype from "./vendor/opentype.min.mjs";

const parseFont = opentype.parse ?? opentype.default?.parse;
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CATALOG = path.resolve(SCRIPT_DIR, "../assets/google-fonts.json");
const WOFF2_USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const PERSONALITY_LABELS = {
  tecnica: "Técnica",
  amigavel: "Amigável",
  criativa: "Criativa",
  elegante: "Elegante",
  editorial: "Editorial",
  institucional: "Institucional",
  artesanal: "Artesanal",
};

const SERIF_FAMILIES = new Set([
  "Cormorant",
  "Playfair Display",
  "Italiana",
  "Marcellus",
  "Fraunces",
  "Young Serif",
  "Newsreader",
  "DM Serif Display",
  "Source Serif 4",
  "Caprasimo",
  "Yeseva One",
]);

/**
 * Interpreta os argumentos de linha de comando.
 *
 * @param {string[]} argv Argumentos recebidos após o caminho do script.
 * @returns {{ name: string, personalities: string[], output: string, catalog: string }}
 */
export function parseArguments(argv) {
  const options = {
    name: "",
    personalities: [],
    output: ".brandfy/font-options",
    catalog: DEFAULT_CATALOG,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--name") {
      options.name = argv[index + 1] ?? "";
      index += 1;
    } else if (argument === "--personality") {
      const raw = argv[index + 1] ?? "";
      options.personalities = raw
        .split(",")
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean);
      index += 1;
    } else if (argument === "--output") {
      options.output = argv[index + 1] ?? options.output;
      index += 1;
    } else if (argument === "--catalog") {
      options.catalog = argv[index + 1] ?? options.catalog;
      index += 1;
    } else {
      throw new Error(`Argumento desconhecido: ${argument}`);
    }
  }

  if (!options.name.trim()) {
    throw new Error('Informe o nome da marca com --name "Marca".');
  }

  return options;
}

/**
 * Escapa texto para uso seguro em atributos e conteúdo HTML/SVG.
 *
 * @param {string} value Texto original.
 * @returns {string}
 */
function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Verifica quais caracteres não espaçados do texto não possuem glifo na fonte.
 *
 * @param {object} font Instância de fonte do opentype.js.
 * @param {string} text Texto a validar.
 * @returns {string[]} Caracteres ausentes (sem duplicatas).
 */
export function findMissingCharacters(font, text) {
  const missing = [];
  const seen = new Set();
  for (const char of text) {
    if (/\s/.test(char) || seen.has(char)) {
      continue;
    }
    const glyph = font.charToGlyph(char);
    if (!glyph || glyph.index === 0) {
      seen.add(char);
      missing.push(char);
    }
  }
  return missing;
}

/**
 * Converte um texto em dados de curva SVG com kerning aplicado.
 *
 * @param {ArrayBuffer | Uint8Array} fontBuffer Conteúdo binário da fonte TTF/OTF.
 * @param {string} text Texto a converter.
 * @param {{ fontSize?: number, letterSpacing?: number }} [settings]
 * @returns {{ pathData: string, viewBox: number[], missingCharacters: string[] }}
 */
export function textToCurves(fontBuffer, text, settings = {}) {
  const arrayBuffer =
    fontBuffer instanceof ArrayBuffer
      ? fontBuffer
      : fontBuffer.buffer.slice(
          fontBuffer.byteOffset,
          fontBuffer.byteOffset + fontBuffer.byteLength,
        );
  const font = parseFont(arrayBuffer);
  const missingCharacters = findMissingCharacters(font, text);
  if (missingCharacters.length > 0) {
    return { pathData: "", viewBox: [0, 0, 0, 0], missingCharacters };
  }

  const fontSize = settings.fontSize ?? 200;
  const letterSpacing = settings.letterSpacing ?? 0;
  const glyphPath = font.getPath(text, 0, 0, fontSize, {
    kerning: true,
    letterSpacing,
  });
  const box = glyphPath.getBoundingBox();
  const width = Math.max(1, box.x2 - box.x1);
  const height = Math.max(1, box.y2 - box.y1);
  const viewBox = [box.x1, box.y1, width, height].map((value) =>
    Number(value.toFixed(2)),
  );
  return {
    pathData: glyphPath.toPathData(2),
    viewBox,
    missingCharacters: [],
  };
}

/**
 * Extrai a primeira URL TTF retornada pelo CSS do Google Fonts.
 *
 * @param {string} css Conteúdo CSS do Google Fonts.
 * @returns {string | null}
 */
export function extractTtfUrl(css) {
  return css.match(/url\((https:\/\/[^)]+\.ttf)\)/i)?.[1] ?? null;
}

/**
 * Extrai os blocos @font-face dos subconjuntos latin e latin-ext do CSS.
 *
 * @param {string} css Conteúdo CSS retornado com User-Agent moderno.
 * @returns {Array<{ subset: string, url: string, unicodeRange: string }>}
 */
export function extractWoff2Subsets(css) {
  const blocks = [];
  const pattern = /\/\*\s*([a-z0-9-]+)\s*\*\/\s*@font-face\s*\{([^}]+)\}/gi;
  for (const match of css.matchAll(pattern)) {
    const subset = match[1].toLowerCase();
    if (subset !== "latin" && subset !== "latin-ext") {
      continue;
    }
    const body = match[2];
    const url = body.match(/url\((https:\/\/[^)]+\.woff2)\)/i)?.[1];
    const unicodeRange =
      body.match(/unicode-range:\s*([^;]+);/i)?.[1]?.trim() ?? "";
    if (url) {
      blocks.push({ subset, url, unicodeRange });
    }
  }
  return blocks;
}

/**
 * Baixa o arquivo TTF de uma família e peso no Google Fonts.
 *
 * @param {string} family Nome exato da família no Google Fonts.
 * @param {number} weight Peso numérico.
 * @param {typeof fetch} fetchImpl Implementação de fetch.
 * @returns {Promise<{ url: string, buffer: ArrayBuffer }>}
 */
async function fetchTitleTtf(family, weight, fetchImpl) {
  const cssUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${weight}`;
  const cssResponse = await fetchImpl(cssUrl);
  if (!cssResponse.ok) {
    throw new Error(
      `Falha ao consultar ${family} (${weight}) no Google Fonts: HTTP ${cssResponse.status}.`,
    );
  }
  const css = await cssResponse.text();
  const ttfUrl = extractTtfUrl(css);
  if (!ttfUrl) {
    throw new Error(
      `O Google Fonts não retornou arquivo TTF para ${family} peso ${weight}.`,
    );
  }
  const fontResponse = await fetchImpl(ttfUrl);
  if (!fontResponse.ok) {
    throw new Error(
      `Falha ao baixar TTF de ${family}: HTTP ${fontResponse.status}.`,
    );
  }
  return { url: ttfUrl, buffer: await fontResponse.arrayBuffer() };
}

/**
 * Baixa os WOFF2 (latin e latin-ext, peso 400) da fonte de corpo e gera
 * declarações @font-face com data URI para manter o HTML sem rede externa.
 *
 * @param {string} family Nome da família de texto.
 * @param {typeof fetch} fetchImpl Implementação de fetch.
 * @returns {Promise<string>}
 */
async function fetchEmbeddedBodyFontCss(family, fetchImpl) {
  const cssUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@400`;
  const cssResponse = await fetchImpl(cssUrl, {
    headers: { "User-Agent": WOFF2_USER_AGENT },
  });
  if (!cssResponse.ok) {
    return "";
  }
  const css = await cssResponse.text();
  const subsets = extractWoff2Subsets(css);
  const faces = [];

  for (const item of subsets) {
    const fontResponse = await fetchImpl(item.url);
    if (!fontResponse.ok) {
      continue;
    }
    const bytes = Buffer.from(await fontResponse.arrayBuffer());
    const base64 = bytes.toString("base64");
    const rangeLine = item.unicodeRange
      ? `\n  unicode-range: ${item.unicodeRange};`
      : "";
    faces.push(
      `@font-face {\n  font-family: "${family}";\n  src: url("data:font/woff2;base64,${base64}") format("woff2");\n  font-style: normal;\n  font-weight: 400;\n  font-display: swap;${rangeLine}\n}`,
    );
  }

  return faces.join("\n");
}

/**
 * Define a pilha de fallback adequada para a família de corpo.
 *
 * @param {string} family Nome da família.
 * @returns {string}
 */
function bodyFallback(family) {
  if (SERIF_FAMILIES.has(family) || /\bserif\b/i.test(family)) {
    return "Georgia, serif";
  }
  return "system-ui, -apple-system, sans-serif";
}

/**
 * Monta o documento HTML autônomo com as opções agrupadas por personalidade,
 * em no máximo duas colunas e com o nome da marca em destaque.
 *
 * @param {{ name: string, options: object[], bodyFontCss: string }} data
 * @returns {string}
 */
export function buildHtmlPage({ name, options, bodyFontCss }) {
  const safeName = escapeHtml(name);
  const groups = new Map();
  for (const option of options) {
    if (!groups.has(option.personality)) {
      groups.set(option.personality, []);
    }
    groups.get(option.personality).push(option);
  }

  const sections = [...groups.entries()]
    .map(([personality, items]) => {
      const groupLabel = PERSONALITY_LABELS[personality] ?? personality;
      const cards = items
        .map((option) => {
          const safeFamily = escapeHtml(option.title.family);
          const safeBody = escapeHtml(option.body.family);
          const brandSvg = `<svg viewBox="${option.viewBox.join(" ")}" role="img" aria-label="${safeName} em ${safeFamily}"><title>${safeName} em ${safeFamily}</title><path fill="currentColor" d="${option.pathData}"/></svg>`;
          const familySvg = option.familyPathData
            ? `<svg class="family-specimen" viewBox="${option.familyViewBox.join(" ")}" role="img" aria-label="${safeFamily}"><title>${safeFamily}</title><path fill="currentColor" d="${option.familyPathData}"/></svg>`
            : `<span class="family-fallback">${safeFamily}</span>`;
          const fontStack = `'${safeBody}', ${bodyFallback(option.body.family)}`;

          return `<article class="card">
  <div class="swatch swatch-light">${brandSvg}</div>
  <div class="swatch swatch-dark">${brandSvg}</div>
  <div class="meta">
    <div class="card-head">
      <span class="num">${option.number}</span>
      <h3 class="family-title" aria-label="${safeFamily} peso ${option.title.weight}">${familySvg}<span class="weight">peso ${option.title.weight}</span></h3>
    </div>
    <p class="note">${escapeHtml(option.note)}</p>
    <dl class="details">
      <div>
        <dt>Fonte de texto</dt>
        <dd>${safeBody}</dd>
      </div>
      <div>
        <dt>Identificador</dt>
        <dd><code class="pair-id">${escapeHtml(option.id)}</code></dd>
      </div>
    </dl>
    <p class="sample" style="font-family: ${fontStack};">Com ${safeBody}, o texto corrido sustenta páginas, manuais e interface com leitura confortável. Acentuação em português: ação, pão, café, único e <span class="nowrap">R$&nbsp;1.250,90</span>.</p>
  </div>
</article>`;
        })
        .join("\n");

      return `<section class="group" aria-labelledby="grupo-${escapeHtml(personality)}">
  <h2 id="grupo-${escapeHtml(personality)}" class="group-title">${escapeHtml(groupLabel)}</h2>
  <div class="grid">
${cards}
  </div>
</section>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Opções de tipografia para ${safeName}</title>
<style>
${bodyFontCss}
*, *::before, *::after { box-sizing: border-box; margin: 0; }
html, body { overflow-x: clip; }
body {
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 16px;
  line-height: 1.55;
  color: #111827;
  background: #f8fafc;
}
main {
  max-width: 1440px;
  margin: 0 auto;
  padding: clamp(24px, 4vw, 64px) clamp(16px, 4vw, 56px);
}
header {
  max-width: 68ch;
  margin-bottom: clamp(32px, 5vw, 56px);
}
h1 {
  font-size: clamp(28px, 4vw, 52px);
  line-height: 1.08;
  letter-spacing: -0.03em;
  color: #0b1220;
  margin-bottom: 12px;
}
header p {
  color: #475569;
  font-size: clamp(15px, 1.2vw, 18px);
}
.group {
  margin-bottom: clamp(40px, 6vw, 72px);
}
.group-title {
  font-size: clamp(22px, 2.4vw, 32px);
  line-height: 1.15;
  letter-spacing: -0.025em;
  color: #0b1220;
  padding-bottom: 12px;
  margin-bottom: 24px;
  border-bottom: 1px solid #cbd5e1;
}
.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(20px, 3vw, 36px);
}
@media (max-width: 820px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
.card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.swatch {
  display: grid;
  place-items: center;
  padding: clamp(32px, 4vw, 56px) clamp(24px, 3.5vw, 44px);
  min-width: 0;
}
.swatch svg {
  display: block;
  width: 100%;
  max-width: 100%;
  height: auto;
  max-height: 112px;
}
.swatch-light {
  background: #f1f5f9;
  color: #0f172a;
  min-height: 196px;
}
.swatch-dark {
  background: #0b1220;
  color: #f8fafc;
  min-height: 164px;
}
.meta {
  padding: clamp(20px, 2.5vw, 28px);
  display: flex;
  flex-direction: column;
  gap: 14px;
  flex: 1;
  min-width: 0;
}
.card-head {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  min-width: 32px;
  height: 32px;
  padding: 0 8px;
  border-radius: 999px;
  background: #0b1220;
  color: #ffffff;
  font-weight: 700;
  font-size: 14px;
}
.family-title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 12px;
  min-width: 0;
  color: #0f172a;
}
.family-specimen {
  display: block;
  height: 24px;
  width: auto;
  max-width: 100%;
}
.family-fallback {
  font-size: 22px;
  line-height: 1.2;
}
.weight {
  font-weight: 500;
  font-size: 14px;
  color: #64748b;
  white-space: nowrap;
}
.note {
  font-size: 15px;
  color: #334155;
}
.details {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 28px;
  padding-top: 4px;
}
.details div {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.details dt {
  font-size: 12px;
  color: #64748b;
}
.details dd {
  font-size: 14px;
  font-weight: 600;
  color: #0f172a;
}
.pair-id {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  font-weight: 500;
  background: #f1f5f9;
  padding: 2px 8px;
  border-radius: 6px;
  color: #0f172a;
  white-space: nowrap;
}
.sample {
  margin-top: auto;
  padding-top: 14px;
  border-top: 1px solid #e2e8f0;
  font-size: 15px;
  line-height: 1.55;
  color: #1e293b;
}
.nowrap {
  white-space: nowrap;
}
</style>
</head>
<body>
<main>
  <header>
    <h1>${safeName} em ${options.length} ${options.length === 1 ? "opção" : "opções"} de tipografia</h1>
    <p>Cada nome foi convertido em curvas para aparecer igual em qualquer computador. Compare o desenho em fundo claro e escuro e informe o número ou identificador do par escolhido para aplicar na marca.</p>
  </header>
${sections}
</main>
</body>
</html>
`;
}

/**
 * Executa a geração das opções tipográficas e grava options.json e index.html.
 *
 * @param {{
 *   name: string,
 *   personalities?: string[],
 *   output: string,
 *   catalog?: string,
 *   fetchImpl?: typeof fetch,
 * }} params
 * @returns {Promise<{ options: object[], skipped: object[], outputDir: string }>}
 */
export async function proposeFonts({
  name,
  personalities = [],
  output,
  catalog = DEFAULT_CATALOG,
  fetchImpl = fetch,
}) {
  const catalogData = JSON.parse(await readFile(path.resolve(catalog), "utf8"));
  const allPairs = catalogData.pairs ?? [];
  const allowed = new Set(personalities.map((item) => item.toLowerCase()));

  const selectedPairs =
    allowed.size > 0
      ? allPairs.filter((pair) => allowed.has(pair.personality.toLowerCase()))
      : allPairs;

  if (selectedPairs.length === 0) {
    const valid = [...new Set(allPairs.map((pair) => pair.personality))].join(", ");
    throw new Error(
      `Nenhum par encontrado para a personalidade informada. Opções válidas: ${valid}.`,
    );
  }

  const options = [];
  const skipped = [];
  const bodyFamilies = new Set();

  const request = (url, init) => fetchWithRetry(url, init, { fetchImpl });
  const titleFonts = await mapLimit(selectedPairs, (pair) =>
    fetchTitleTtf(pair.title.family, pair.title.weight, request),
  );

  for (const [index, pair] of selectedPairs.entries()) {
    const { url, buffer } = titleFonts[index];
    const curves = textToCurves(buffer, name);
    if (curves.missingCharacters.length > 0) {
      skipped.push({
        id: pair.id,
        family: pair.title.family,
        missingCharacters: curves.missingCharacters,
      });
      continue;
    }

    const familyCurves = textToCurves(buffer, pair.title.family, { fontSize: 100 });

    bodyFamilies.add(pair.body.family);
    options.push({
      number: options.length + 1,
      id: pair.id,
      personality: pair.personality,
      title: pair.title,
      body: pair.body,
      note: pair.note,
      license: pair.license,
      ttfUrl: url,
      viewBox: curves.viewBox,
      pathData: curves.pathData,
      familyViewBox: familyCurves.missingCharacters.length === 0 ? familyCurves.viewBox : null,
      familyPathData: familyCurves.missingCharacters.length === 0 ? familyCurves.pathData : "",
    });
  }

  if (options.length === 0) {
    throw new Error(
      `Nenhuma fonte do catálogo cobriu todos os caracteres de "${name}".`,
    );
  }

  const bodyCssParts = (
    await mapLimit(bodyFamilies, (family) => fetchEmbeddedBodyFontCss(family, request))
  ).filter(Boolean);

  const outputDir = path.resolve(output);
  await mkdir(outputDir, { recursive: true });

  const jsonPayload = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    name,
    personalities: allowed.size > 0 ? [...allowed] : "all",
    options,
    skipped,
  };
  await writeFile(
    path.join(outputDir, "options.json"),
    `${JSON.stringify(jsonPayload, null, 2)}\n`,
    "utf8",
  );

  const html = buildHtmlPage({
    name,
    options,
    bodyFontCss: bodyCssParts.join("\n"),
  });
  await writeFile(path.join(outputDir, "index.html"), html, "utf8");

  return { options, skipped, outputDir };
}

async function main() {
  const args = parseArguments(process.argv.slice(2));
  const result = await proposeFonts(args);
  if (result.skipped.length > 0) {
    for (const item of result.skipped) {
      console.warn(
        `Aviso: ${item.family} ignorada por não conter os caracteres: ${item.missingCharacters.join(", ")}.`,
      );
    }
  }
  console.log(
    `${result.options.length} opções geradas em ${result.outputDir} (index.html e options.json).`,
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  try {
    await main();
  } catch (error) {
    console.error(
      `Erro: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  }
}
