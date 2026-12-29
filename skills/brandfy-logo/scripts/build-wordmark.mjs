/**
 * Converte o nome da marca em curvas SVG puras e monta wordmark ou assinatura
 * horizontal com símbolo opcional.
 *
 * Usa opentype.js local para gerar um SVG sem elementos <text>, com viewBox
 * justo, kerning aplicado, suporte a eixo wght em fontes variáveis, role="img"
 * e <title>. Quando usa --family, envia ao Google Fonts apenas o nome da
 * família e o peso, nunca o nome da marca.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fetchWithRetry } from "./network.mjs";
import * as opentype from "./vendor/opentype.min.mjs";

const parseFont = opentype.parse ?? opentype.default?.parse;

const PRESENTATION_ATTRIBUTES = new Set([
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-opacity",
  "color",
  "opacity",
  "style",
  "class",
  "clip-rule",
  "paint-order",
  "vector-effect",
  "shape-rendering",
  "color-interpolation",
  "color-interpolation-filters",
]);

/**
 * Interpreta os argumentos de linha de comando.
 *
 * @param {string[]} argv Argumentos recebidos após o caminho do script.
 * @returns {{
 *   name: string,
 *   family: string,
 *   weight: number | null,
 *   font: string,
 *   tracking: number,
 *   symbol: string,
 *   color: string,
 *   output: string,
 * }}
 */
export function parseArguments(argv) {
  const options = {
    name: "",
    family: "",
    weight: null,
    font: "",
    tracking: 0,
    symbol: "",
    color: "#111111",
    output: "",
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--name") {
      options.name = argv[index + 1] ?? "";
      index += 1;
    } else if (argument === "--family") {
      options.family = argv[index + 1] ?? "";
      index += 1;
    } else if (argument === "--weight") {
      const raw = argv[index + 1];
      const parsed = Number(raw);
      if (!raw || !Number.isFinite(parsed) || parsed <= 0) {
        throw new Error("Informe um peso numérico válido com --weight N.");
      }
      options.weight = parsed;
      index += 1;
    } else if (argument === "--font") {
      options.font = argv[index + 1] ?? "";
      index += 1;
    } else if (argument === "--tracking") {
      options.tracking = Number(argv[index + 1]);
      index += 1;
    } else if (argument === "--symbol") {
      options.symbol = argv[index + 1] ?? "";
      index += 1;
    } else if (argument === "--color") {
      options.color = argv[index + 1] ?? options.color;
      index += 1;
    } else if (argument === "--output") {
      options.output = argv[index + 1] ?? "";
      index += 1;
    } else {
      throw new Error(`Argumento desconhecido: ${argument}`);
    }
  }

  if (!options.name.trim()) {
    throw new Error('Informe o nome da marca com --name "Marca".');
  }
  if (!options.output.trim()) {
    throw new Error("Informe o caminho de saída com --output arquivo.svg.");
  }
  if (!options.font && !options.family) {
    throw new Error(
      'Informe --font arquivo.ttf ou --family "Nome" --weight N.',
    );
  }
  if (options.font && options.family) {
    throw new Error("Use --font ou --family, não ambos ao mesmo tempo.");
  }
  if (
    options.family &&
    (options.weight === null || !Number.isFinite(options.weight) || options.weight <= 0)
  ) {
    throw new Error("Informe um peso numérico válido com --weight N.");
  }
  if (!Number.isFinite(options.tracking)) {
    throw new Error("O valor de --tracking precisa ser numérico.");
  }
  // O valor é proporcional ao tamanho da letra. Quem pensa em pixels passaria
  // -5, que inverte a ordem das letras.
  if (Math.abs(options.tracking) > 0.5) {
    throw new Error(
      "O --tracking é proporcional ao tamanho da letra e vai de -0.5 a 0.5. Para aproximar as letras, use um valor como -0.03.",
    );
  }

  return options;
}

/**
 * Escapa texto para uso seguro em conteúdo e atributos XML/SVG.
 *
 * @param {string} value Texto original.
 * @returns {string}
 */
function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/**
 * Verifica quais caracteres não espaçados do nome não existem na fonte.
 *
 * @param {object} font Instância de fonte carregada pelo opentype.js.
 * @param {string} text Texto do wordmark.
 * @returns {string[]}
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
 * Valida e aplica o peso desejado em fontes variáveis (eixo wght) ou confere
 * o peso declarado em fontes estáticas.
 *
 * @param {object} font Instância de fonte carregada pelo opentype.js.
 * @param {number | null} weight Peso solicitado pelo usuário.
 * @param {string} sourceLabel Identificação legível da fonte.
 * @returns {{ variation?: { wght: number } }}
 */
export function resolveWeightVariation(font, weight, sourceLabel) {
  const wghtAxis = font.tables?.fvar?.axes?.find((axis) => axis.tag === "wght");

  if (wghtAxis) {
    if (weight === null || weight === undefined) {
      throw new Error(
        `A fonte variável "${sourceLabel}" possui eixo de peso (wght) de ${wghtAxis.minValue} a ${wghtAxis.maxValue}. Informe o peso desejado com --weight N.`,
      );
    }
    if (weight < wghtAxis.minValue || weight > wghtAxis.maxValue) {
      throw new Error(
        `O peso ${weight} está fora da faixa aceita pela fonte variável "${sourceLabel}" (${wghtAxis.minValue} a ${wghtAxis.maxValue}).`,
      );
    }
    font.variation?.set?.({ wght: weight });
    return { variation: { wght: weight } };
  }

  if (weight !== null && weight !== undefined) {
    const staticWeight = font.tables?.os2?.usWeightClass;
    if (Number.isFinite(staticWeight) && staticWeight !== weight) {
      throw new Error(
        `A fonte estática "${sourceLabel}" tem peso ${staticWeight}, diferente do --weight ${weight} informado. Use --weight ${staticWeight} ou escolha outro arquivo de fonte.`,
      );
    }
  }

  return {};
}

/**
 * Mede a altura das maiúsculas da fonte (capHeight) em unidades do fontSize,
 * usando sCapHeight da tabela OS/2 com reserva medindo a letra "H".
 *
 * @param {object} font Instância da fonte.
 * @param {number} fontSize Tamanho de referência em px.
 * @param {object} pathOptions Opções de kerning/variação.
 * @returns {number}
 */
export function measureCapHeight(font, fontSize, pathOptions) {
  const os2CapHeight = font.tables?.os2?.sCapHeight;
  if (
    Number.isFinite(os2CapHeight) &&
    os2CapHeight > 0 &&
    Number.isFinite(font.unitsPerEm) &&
    font.unitsPerEm > 0
  ) {
    return (os2CapHeight / font.unitsPerEm) * fontSize;
  }

  const hGlyph = font.charToGlyph("H");
  if (hGlyph && hGlyph.index !== 0) {
    const hBox = font.getPath("H", 0, 0, fontSize, pathOptions).getBoundingBox();
    const measured = hBox.y2 - hBox.y1;
    if (measured > 0) {
      return measured;
    }
  }

  return fontSize * 0.72;
}

/**
 * Extrai a URL do arquivo TTF no CSS do Google Fonts.
 *
 * @param {string} css Conteúdo CSS.
 * @returns {string | null}
 */
function extractTtfUrl(css) {
  return css.match(/url\((https:\/\/[^)]+\.ttf)\)/i)?.[1] ?? null;
}

/**
 * Carrega o buffer da fonte a partir de um arquivo local ou do Google Fonts.
 *
 * @param {{ font?: string, family?: string, weight?: number | null, fetchImpl?: typeof fetch }} params
 * @returns {Promise<{ buffer: ArrayBuffer, sourceLabel: string }>}
 */
async function loadFontBuffer({
  font,
  family,
  weight,
  fetchImpl: baseFetch = fetch,
}) {
  const fetchImpl = (url, init) =>
    fetchWithRetry(url, init, { fetchImpl: baseFetch });
  if (font) {
    const raw = await readFile(path.resolve(font));
    return {
      buffer: raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
      sourceLabel: path.basename(font),
    };
  }

  const cssUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${weight}`;
  const cssResponse = await fetchImpl(cssUrl);
  if (!cssResponse.ok) {
    throw new Error(
      `Falha ao consultar "${family}" peso ${weight} no Google Fonts: HTTP ${cssResponse.status}.`,
    );
  }
  const css = await cssResponse.text();
  const ttfUrl = extractTtfUrl(css);
  if (!ttfUrl) {
    throw new Error(
      `O Google Fonts não retornou arquivo TTF para "${family}" peso ${weight}.`,
    );
  }
  const fontResponse = await fetchImpl(ttfUrl);
  if (!fontResponse.ok) {
    throw new Error(
      `Falha ao baixar TTF de "${family}": HTTP ${fontResponse.status}.`,
    );
  }
  return {
    buffer: await fontResponse.arrayBuffer(),
    sourceLabel: `${family} ${weight}`,
  };
}

/**
 * Extrai viewBox, atributos de apresentação, namespaces e conteúdo interno de
 * um arquivo SVG de símbolo para preservá-los na composição horizontal.
 *
 * @param {string} svgContent Conteúdo completo do SVG do símbolo.
 * @returns {{
 *   x: number,
 *   y: number,
 *   width: number,
 *   height: number,
 *   inner: string,
 *   presentationAttrs: Record<string, string>,
 *   namespaces: Record<string, string>,
 * }}
 */
export function parseSymbolSvg(svgContent) {
  const openTagMatch = svgContent.match(/<svg\b([^>]*)>/i);
  if (!openTagMatch) {
    throw new Error("O arquivo do símbolo não contém uma tag <svg> válida.");
  }

  const rootAttrsRaw = openTagMatch[1];
  const viewBoxMatch = rootAttrsRaw.match(
    /\bviewBox\s*=\s*["']\s*([-\d.]+)\s+([-\d.]+)\s+([\d.]+)\s+([\d.]+)\s*["']/i,
  );
  if (!viewBoxMatch) {
    throw new Error("O SVG do símbolo precisa declarar um viewBox válido.");
  }

  const x = Number(viewBoxMatch[1]);
  const y = Number(viewBoxMatch[2]);
  const width = Number(viewBoxMatch[3]);
  const height = Number(viewBoxMatch[4]);
  if (width <= 0 || height <= 0) {
    throw new Error("O viewBox do símbolo precisa ter largura e altura positivas.");
  }

  const presentationAttrs = {};
  const namespaces = {};
  const attrPattern = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const match of rootAttrsRaw.matchAll(attrPattern)) {
    const attrName = match[1];
    const attrValue = match[2] ?? match[3] ?? "";
    const lowerName = attrName.toLowerCase();
    if (lowerName.startsWith("xmlns:")) {
      namespaces[attrName] = attrValue;
    } else if (PRESENTATION_ATTRIBUTES.has(lowerName)) {
      presentationAttrs[attrName] = attrValue;
    }
  }

  const inner = svgContent
    .replace(/^[\s\S]*?<svg\b[^>]*>/i, "")
    .replace(/<\/svg>\s*$/i, "")
    .replace(/<(title|desc)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .trim();

  return { x, y, width, height, inner, presentationAttrs, namespaces };
}

/**
 * Serializa um mapa de atributos XML/SVG em string pronta para inserção.
 *
 * @param {Record<string, string>} attrs Mapa de atributos.
 * @returns {string}
 */
function serializeAttrs(attrs) {
  const parts = Object.entries(attrs).map(
    ([key, value]) => `${key}="${escapeXml(value)}"`,
  );
  return parts.length > 0 ? ` ${parts.join(" ")}` : "";
}

/**
 * Gera o SVG em curvas para o wordmark ou para a assinatura horizontal.
 *
 * @param {{
 *   name: string,
 *   font?: string,
 *   family?: string,
 *   weight?: number | null,
 *   tracking?: number,
 *   symbol?: string,
 *   color?: string,
 *   output?: string,
 *   fetchImpl?: typeof fetch,
 * }} params
 * @returns {Promise<{ svg: string, viewBox: string, outputPath: string | null, capHeightPx: number }>}
 */
export async function buildWordmark({
  name,
  font = "",
  family = "",
  weight = null,
  tracking = 0,
  symbol = "",
  color = "#111111",
  output = "",
  fetchImpl = fetch,
}) {
  const { buffer, sourceLabel } = await loadFontBuffer({
    font,
    family,
    weight,
    fetchImpl,
  });
  const parsedFont = parseFont(buffer);
  const variationOption = resolveWeightVariation(parsedFont, weight, sourceLabel);

  const missing = findMissingCharacters(parsedFont, name);
  if (missing.length > 0) {
    throw new Error(
      `A fonte "${sourceLabel}" não contém os caracteres necessários para "${name}": ${missing.join(", ")}. Escolha outra fonte com cobertura completa do idioma.`,
    );
  }

  const fontSize = 200;
  const pathOptions = {
    kerning: true,
    letterSpacing: tracking,
    ...variationOption,
  };
  const glyphPath = parsedFont.getPath(name, 0, 0, fontSize, pathOptions);
  const box = glyphPath.getBoundingBox();
  const pathWidth = Math.max(1, box.x2 - box.x1);
  const pathHeight = Math.max(1, box.y2 - box.y1);
  const capHeight = measureCapHeight(parsedFont, fontSize, pathOptions);
  const pathData = glyphPath.toPathData(2);
  const safeTitle = escapeXml(name);
  const safeColor = escapeXml(color);

  let svg;
  let viewBox;
  let capHeightPx = Number(capHeight.toFixed(2));

  if (symbol) {
    const symbolRaw = await readFile(path.resolve(symbol), "utf8");
    const sym = parseSymbolSvg(symbolRaw);

    const baseCanvasHeight = 320;
    const padding = 16;
    const symbolTargetHeight = baseCanvasHeight - padding * 2;
    const symbolScale = symbolTargetHeight / sym.height;
    const symbolScaledWidth = sym.width * symbolScale;
    const gap = Math.round(symbolTargetHeight * 0.22);

    const capTargetHeight = symbolTargetHeight * 0.44;
    const wordScale = capTargetHeight / capHeight;
    capHeightPx = Number((capHeight * wordScale).toFixed(2));

    const wordScaledWidth = pathWidth * wordScale;
    const wordX = padding + symbolScaledWidth + gap;

    const symbolCenterY = padding + symbolTargetHeight / 2;
    const baselineY = symbolCenterY + capTargetHeight / 2;
    const wordTop = baselineY + box.y1 * wordScale;
    const wordBottom = baselineY + box.y2 * wordScale;

    const shiftY = Math.max(0, Math.ceil(padding - wordTop));
    const finalHeight = Math.ceil(
      Math.max(baseCanvasHeight + shiftY, wordBottom + shiftY + padding),
    );
    const totalWidth = Math.ceil(wordX + wordScaledWidth + padding);

    viewBox = `0 0 ${totalWidth} ${finalHeight}`;
    const symbolTx = (padding - sym.x * symbolScale).toFixed(2);
    const symbolTy = (padding + shiftY - sym.y * symbolScale).toFixed(2);
    const wordTx = (wordX - box.x1 * wordScale).toFixed(2);
    const wordTy = (baselineY + shiftY).toFixed(2);

    const nsAttrs = serializeAttrs(sym.namespaces);
    const groupPresentationAttrs = serializeAttrs(sym.presentationAttrs);

    svg = [
      `<svg xmlns="http://www.w3.org/2000/svg"${nsAttrs} viewBox="${viewBox}" role="img" aria-label="${safeTitle}">`,
      `  <title>${safeTitle}</title>`,
      `  <g${groupPresentationAttrs} transform="translate(${symbolTx} ${symbolTy}) scale(${symbolScale.toFixed(4)})">${sym.inner}</g>`,
      `  <path fill="${safeColor}" transform="translate(${wordTx} ${wordTy}) scale(${wordScale.toFixed(4)})" d="${pathData}"/>`,
      "</svg>",
      "",
    ].join("\n");
  } else {
    const vbX = Number(box.x1.toFixed(2));
    const vbY = Number(box.y1.toFixed(2));
    const vbW = Number(pathWidth.toFixed(2));
    const vbH = Number(pathHeight.toFixed(2));
    viewBox = `${vbX} ${vbY} ${vbW} ${vbH}`;

    svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${safeTitle}">`,
      `  <title>${safeTitle}</title>`,
      `  <path fill="${safeColor}" d="${pathData}"/>`,
      "</svg>",
      "",
    ].join("\n");
  }

  let outputPath = null;
  if (output) {
    outputPath = path.resolve(output);
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, svg, "utf8");
  }

  return { svg, viewBox, outputPath, capHeightPx };
}

async function main() {
  const args = parseArguments(process.argv.slice(2));
  const result = await buildWordmark(args);
  console.log(
    `Wordmark em curvas salvo em ${result.outputPath} (viewBox ${result.viewBox}).`,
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
