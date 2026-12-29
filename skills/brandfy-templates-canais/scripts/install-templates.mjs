/**
 * Copia os modelos SVG editáveis da skill para o diretório da marca.
 *
 * Quando palette.json e fonts.json existem no projeto, preenche cores, fontes
 * e nome da marca automaticamente nos modelos copiados. Arquivos que a pessoa
 * já alterou ou mantém no destino são preservados, salvo com --force.
 */

import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const SKILL_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

/**
 * Interpreta os argumentos de linha de comando.
 *
 * @param {string[]} argv Argumentos após o caminho do script.
 * @returns {{ project: string, output: string | null, force: boolean }}
 */
export function parseArguments(argv) {
  const options = { project: ".", output: null, force: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--project") {
      const next = argv[index + 1];
      if (!next) throw new Error("Informe o diretório do projeto após --project.");
      options.project = next;
      index += 1;
    } else if (arg === "--output") {
      const next = argv[index + 1];
      if (!next) throw new Error("Informe o diretório de saída após --output.");
      options.output = next;
      index += 1;
    } else if (arg === "--force") {
      options.force = true;
    } else {
      throw new Error(`Argumento desconhecido: ${arg}`);
    }
  }
  return options;
}

/**
 * Normaliza cor hexadecimal (#RGB ou #RRGGBB) para #RRGGBB em maiúsculas.
 *
 * @param {unknown} value
 * @returns {string | null}
 */
function normalizeHex(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const short = trimmed.match(/^#([0-9a-f]{3})$/i);
  if (short) {
    const [r, g, b] = short[1].split("");
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const full = trimmed.match(/^#([0-9a-f]{6})$/i);
  return full ? `#${full[1]}`.toUpperCase() : null;
}

/**
 * Escapa texto para inserção segura dentro de um nó <text> SVG.
 *
 * @param {string} value
 * @returns {string}
 */
function escapeXml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Calcula a luminância relativa WCAG de um hexadecimal.
 *
 * @param {string} hex
 * @returns {number}
 */
function luminance(hex) {
  const channels = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/**
 * Calcula a razão de contraste WCAG entre duas cores.
 *
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Escolhe a primeira cor candidata com contraste suficiente sobre o fundo.
 *
 * @param {string} bg
 * @param {Array<string | null | undefined>} candidates
 * @param {number} [minRatio=4.5]
 * @returns {string}
 */
function pickColor(bg, candidates, minRatio = 4.5) {
  const valid = [...new Set(candidates.map(normalizeHex).filter(Boolean))];
  for (const hex of valid) {
    if (contrast(bg, hex) >= minRatio) return hex;
  }
  return contrast(bg, "#111111") >= contrast(bg, "#FFFFFF")
    ? "#111111"
    : "#FFFFFF";
}

/**
 * Lê um arquivo JSON opcional, devolvendo null se não existir ou estiver inválido.
 *
 * @param {string} filePath
 * @returns {Promise<object | null>}
 */
async function readOptionalJson(filePath) {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch {
    return null;
  }
}

/**
 * Deriva mapa de cores, fontes e nome da marca a partir dos arquivos do projeto.
 *
 * @param {object | null} palette
 * @param {object | null} fonts
 * @param {object | null} guide
 * @returns {object}
 */
function deriveBrandMapping(palette, fonts, guide) {
  const brandName =
    String(guide?.name ?? palette?.name ?? "").trim() || null;

  let colors = null;
  if (palette) {
    const primary = palette.families?.primary ?? {};
    const accent = palette.families?.accent ?? {};
    const neutral = palette.families?.neutral ?? {};

    const paper = normalizeHex(palette.light?.background) ?? "#FFFFFF";
    const soft =
      normalizeHex(palette.light?.surface) ??
      normalizeHex(neutral[50]) ??
      "#F8FAFC";
    const darkBg =
      normalizeHex(palette.dark?.background) ??
      normalizeHex(primary[950]) ??
      normalizeHex(neutral[950]) ??
      "#111111";
    const darkSurface =
      normalizeHex(palette.dark?.surface) ??
      normalizeHex(primary[900]) ??
      normalizeHex(primary[800]) ??
      darkBg;
    const accentBg =
      normalizeHex(palette.projectColor?.hex) ??
      normalizeHex(accent[500]) ??
      normalizeHex(primary[500]) ??
      darkSurface;
    const accentSoft =
      normalizeHex(primary[400]) ??
      normalizeHex(accent[300]) ??
      normalizeHex(primary[300]) ??
      accentBg;
    const ink = pickColor(paper, [palette.light?.text, darkBg, "#111111"]);
    const inkMuted = pickColor(paper, [palette.light?.textMuted, ink]);
    const lightText = pickColor(darkSurface, [
      palette.dark?.text,
      paper,
      "#FFFFFF",
    ]);
    const lightMuted = pickColor(darkSurface, [
      palette.dark?.textMuted,
      lightText,
    ]);
    const accentOnLight = pickColor(paper, [
      palette.light?.accent,
      palette.light?.focus,
      accentBg,
      ink,
    ]);
    const accentOnDark = pickColor(darkSurface, [
      palette.dark?.accent,
      palette.dark?.focus,
      accentSoft,
      lightText,
    ]);
    const onAccent = pickColor(accentBg, [lightText, ink]);

    colors = {
      "#020617": darkBg,
      "#172554": darkSurface,
      "#2563EB": accentBg,
      "#60A5FA": accentSoft,
      "#1D4ED8": accentOnLight,
      "#93C5FD": accentOnDark,
      "#F8FAFC": soft,
      "#F1F5F9": soft,
      "#FFFFFF": paper,
      "#334155": inkMuted,
      "#E2E8F0": lightMuted,
      onAccent,
      ink,
      lightText,
    };
  }

  let fontStack = null;
  if (fonts && Array.isArray(fonts.families)) {
    const heading = fonts.families.find((f) => f.role === "heading");
    const body = fonts.families.find((f) => f.role === "body");
    const pick = heading ?? body;
    if (pick?.name) {
      const fb = pick.fallback || "sans-serif";
      fontStack = `${pick.name}, ${fb}`;
    }
  }

  return { brandName, colors, fontStack };
}

/**
 * Aplica cores, fonte e nome da marca a um SVG modelo.
 *
 * @param {string} svgContent Conteúdo SVG original.
 * @param {{ brandName: string | null, colors: object | null, fontStack: string | null }} mapping
 * @returns {string}
 */
export function applyBrandToSvg(svgContent, mapping) {
  let out = svgContent;

  if (mapping.colors) {
    const c = mapping.colors;
    const isDarkTemplate = /<rect\s+width="[^"]+"\s+height="[^"]+"\s+fill="#020617"/i.test(
      out,
    );

    const replacements = [
      ["#020617", isDarkTemplate ? c["#020617"] : c.ink],
      ["#172554", c["#172554"]],
      ["#2563EB", c["#2563EB"]],
      ["#60A5FA", c["#60A5FA"]],
      ["#1D4ED8", c["#1D4ED8"]],
      ["#93C5FD", c["#93C5FD"]],
      ["#F8FAFC", isDarkTemplate ? c.lightText : c["#F8FAFC"]],
      ["#F1F5F9", c["#F1F5F9"]],
      ["#334155", c["#334155"]],
      ["#E2E8F0", c["#E2E8F0"]],
      ["#FFFFFF", isDarkTemplate ? c.onAccent : c["#FFFFFF"]],
    ];

    // Substituição em dois passos por marcador temporário para evitar colisão entre cores
    replacements.forEach(([from], index) => {
      out = out.replace(new RegExp(from, "gi"), `__BF_COLOR_${index}__`);
    });
    replacements.forEach(([, to], index) => {
      out = out.replaceAll(`__BF_COLOR_${index}__`, to);
    });
  }

  if (mapping.fontStack) {
    out = out.replaceAll("Inter, sans-serif", escapeXml(mapping.fontStack));
  }

  if (mapping.brandName) {
    out = out.replaceAll(">Sua marca<", `>${escapeXml(mapping.brandName)}<`);
  }

  return out;
}

/**
 * Copia e preenche os templates SVG da skill no projeto indicado, preservando
 * arquivos já existentes no destino (exceto com force: true).
 *
 * @param {{ project?: string, output?: string | null, force?: boolean }} [options]
 * @returns {Promise<{ output: string, copied: string[], skipped: string[], branded: boolean }>}
 */
export async function installTemplates({
  project = ".",
  output = null,
  force = false,
} = {}) {
  const projectRoot = path.resolve(project);
  const targetDir = path.resolve(
    output ?? path.join(projectRoot, "brand", "templates"),
  );
  const sourceDir = path.join(SKILL_ROOT, "assets");

  const palette = await readOptionalJson(
    path.join(projectRoot, "brand", "colors", "palette.json"),
  );
  const fonts = await readOptionalJson(
    path.join(projectRoot, ".brandfy", "fonts.json"),
  );
  const guide = await readOptionalJson(
    path.join(projectRoot, ".brandfy", "guide.json"),
  );

  const mapping = deriveBrandMapping(palette, fonts, guide);
  const branded = Boolean(mapping.colors || mapping.fontStack || mapping.brandName);

  await mkdir(targetDir, { recursive: true });

  const copied = [];
  const skipped = [];

  for (const entry of await readdir(sourceDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".svg")) continue;
    const destPath = path.join(targetDir, entry.name);

    if (!force && existsSync(destPath)) {
      skipped.push(entry.name);
      continue;
    }

    const raw = await readFile(path.join(sourceDir, entry.name), "utf8");
    const finalSvg = branded ? applyBrandToSvg(raw, mapping) : raw;
    await writeFile(destPath, finalSvg, "utf8");
    copied.push(entry.name);
  }

  return { output: targetDir, copied, skipped, branded };
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const result = await installTemplates(options);
  console.log(
    `Templates disponíveis em ${result.output} (${result.copied.length} copiados, ${result.skipped.length} preservados).`,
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
