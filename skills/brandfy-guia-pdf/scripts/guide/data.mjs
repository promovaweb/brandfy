/**
 * Leitura das fontes únicas da marca (palette.json, fonts.json, logos e
 * guide.json) e conferência de pendências antes da geração do guia.
 */

import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { resolvePaletteToken } from "./color.mjs";
import { validateSafeSvg } from "./svg.mjs";

const WEIGHT_LABELS = new Map([
  [100, "Fina"],
  [200, "Extraleve"],
  [300, "Leve"],
  [400, "Normal"],
  [500, "Média"],
  [600, "Seminegrito"],
  [700, "Negrito"],
  [800, "Extranegrito"],
  [900, "Pesada"],
]);

const PENDING_PATTERNS = [
  /^\s*$/,
  /\bpendente\b/i,
  /\btodo\b/i,
  /\btbd\b/i,
  /\ba\s+definir\b/i,
  /\bpreencher\b/i,
  /\blorem\s+ipsum\b/i,
  /\bplaceholder\b/i,
  /\btexto\s+de\s+exemplo\b/i,
  /\bexemplo\s+de\s+texto\b/i,
  /^nome\s+da\s+marca$/i,
  /^seu\s+nome$/i,
  /^sua\s+empresa$/i,
  /^\s*\[[^\]]+\]\s*$/,
  /\{\{[^}]+\}\}/,
  /\bxxx+\b/i,
];

/**
 * Verifica se um texto parece vazio ou de preenchimento pendente.
 *
 * @param {unknown} value Valor textual.
 * @returns {boolean}
 */
export function isPendingText(value) {
  if (typeof value !== "string") return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return PENDING_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/**
 * Varre guide.json em busca de campos vazios ou com texto pendente/de exemplo.
 *
 * @param {object} guide Conteúdo de .brandfy/guide.json.
 * @returns {Array<{ field: string, file: string, reason: string }>}
 */
export function findPendingFields(guide) {
  const issues = [];
  const file = ".brandfy/guide.json";
  const check = (field, value, required = false) => {
    if (value === undefined || value === null) {
      if (required) {
        issues.push({ field, file, reason: "campo obrigatório ausente" });
      }
      return;
    }
    if (typeof value === "string" && isPendingText(value)) {
      issues.push({
        field,
        file,
        reason: value.trim()
          ? `contém texto pendente ou de exemplo ("${value.trim()}")`
          : "está vazio",
      });
    }
  };

  check("name", guide?.name, true);
  check("summary", guide?.summary);
  check("promise", guide?.promise);
  check("mission", guide?.mission);
  check("vision", guide?.vision);

  if (Array.isArray(guide?.values)) {
    guide.values.forEach((item, index) => {
      check(`values[${index}].name`, item?.name, true);
      check(`values[${index}].text`, item?.text, true);
    });
  }

  if (guide?.logo) {
    check("logo.clearSpace", guide.logo.clearSpace);
    check("logo.minIcon", guide.logo.minIcon);
    check("logo.minLogo", guide.logo.minLogo);
  }

  if (Array.isArray(guide?.colors)) {
    guide.colors.forEach((item, index) => {
      check(`colors[${index}].name`, item?.name, true);
      check(`colors[${index}].token`, item?.token, true);
      check(`colors[${index}].use`, item?.use, true);
    });
  }

  if (guide?.voice) {
    (guide.voice.avoid ?? []).forEach((item, index) => {
      check(`voice.avoid[${index}]`, item, true);
    });
    (guide.voice.prefer ?? []).forEach((item, index) => {
      check(`voice.prefer[${index}]`, item, true);
    });
  }

  if (Array.isArray(guide?.tones)) {
    guide.tones.forEach((item, index) => {
      check(`tones[${index}].situation`, item?.situation, true);
      check(`tones[${index}].tone`, item?.tone, true);
    });
  }

  if (guide?.typography) {
    check("typography.headingUse", guide.typography.headingUse);
    check("typography.bodyUse", guide.typography.bodyUse);
    (guide.typography.hierarchy ?? []).forEach((item, index) => {
      check(`typography.hierarchy[${index}].label`, item?.label, true);
      check(`typography.hierarchy[${index}].text`, item?.text, true);
    });
  }

  if (guide?.pieces) {
    check("pieces.headline", guide.pieces.headline);
    check("pieces.message", guide.pieces.message);
    check("pieces.question", guide.pieces.question);
    check("pieces.listTitle", guide.pieces.listTitle);
    check("pieces.cta", guide.pieces.cta);
    check("pieces.site", guide.pieces.site);
    (guide.pieces.options ?? []).forEach((item, index) => {
      check(`pieces.options[${index}]`, item, true);
    });
    (guide.pieces.steps ?? []).forEach((item, index) => {
      check(`pieces.steps[${index}]`, item, true);
    });
    if (guide.pieces.carousel) {
      check("pieces.carousel.cover", guide.pieces.carousel.cover);
      check("pieces.carousel.closing", guide.pieces.carousel.closing);
      (guide.pieces.carousel.pages ?? []).forEach((item, index) => {
        check(`pieces.carousel.pages[${index}]`, item, true);
      });
    }
  }

  return issues;
}

/**
 * Converte um peso numérico no rótulo em pt-BR exibido na amostra da fonte.
 *
 * @param {number} weight Peso numérico (100 a 900).
 * @returns {string}
 */
export function weightLabel(weight) {
  return WEIGHT_LABELS.get(weight) ?? `Peso ${weight}`;
}

/**
 * Extrai a lista de pesos disponíveis de uma família declarada em fonts.json.
 *
 * @param {object} family Entrada de família em .brandfy/fonts.json.
 * @returns {number[]}
 */
export function extractFamilyWeights(family) {
  const weights = new Set();
  for (const file of family?.files ?? []) {
    const raw = String(file.weight ?? "400").trim();
    const rangeMatch = raw.match(/^(\d+)\s+(\d+)$/);
    if (rangeMatch) {
      const min = Number(rangeMatch[1]);
      const max = Number(rangeMatch[2]);
      const defaults = family.role === "heading" ? [500, 700, 800] : [400, 500, 700];
      for (const candidate of defaults) {
        if (candidate >= min && candidate <= max) {
          weights.add(candidate);
        }
      }
      if (weights.size === 0) {
        weights.add(min);
        if (max !== min) weights.add(max);
      }
    } else {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed > 0) {
        weights.add(parsed);
      }
    }
  }
  return [...weights].sort((a, b) => a - b);
}

/**
 * Lê um JSON obrigatório com mensagem clara em caso de ausência ou sintaxe inválida.
 *
 * @param {string} filePath Caminho absoluto.
 * @param {string} displayPath Caminho relativo amigável.
 * @returns {Promise<object>}
 */
async function readRequiredJson(filePath, displayPath) {
  if (!existsSync(filePath)) {
    throw new Error(
      `Arquivo obrigatório não encontrado: ${displayPath}. Crie ou preencha esse arquivo antes de gerar o guia.`,
    );
  }
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    throw new Error(
      `Não foi possível ler ${displayPath} como JSON válido: ${error.message}`,
    );
  }
}

/**
 * Lê um SVG opcional de brand/logo/svg/ e valida sua segurança.
 *
 * @param {string} logoDir Caminho de brand/logo/svg/.
 * @param {string} name Nome base sem extensão.
 * @returns {Promise<{ file: string, content: string } | null>}
 */
async function readOptionalLogo(logoDir, name) {
  const filePath = path.join(logoDir, `${name}.svg`);
  if (!existsSync(filePath)) return null;
  const content = await readFile(filePath, "utf8");
  validateSafeSvg(content, `brand/logo/svg/${name}.svg`);
  return { file: `brand/logo/svg/${name}.svg`, content };
}

/**
 * Resolve os arquivos locais de fonte em brand/fonts/ para cada família de
 * .brandfy/fonts.json, sem nenhuma requisição externa.
 *
 * @param {string} projectRoot Raiz do projeto.
 * @param {object | null} fontsManifest Conteúdo de .brandfy/fonts.json.
 * @returns {Promise<{ heading: object | null, body: object | null, copyFiles: Array<{ source: string, targetName: string }> }>}
 */
async function resolveFonts(projectRoot, fontsManifest) {
  if (!fontsManifest || !Array.isArray(fontsManifest.families)) {
    return { heading: null, body: null, copyFiles: [] };
  }

  const fontsDir = path.join(projectRoot, "brand", "fonts");
  const availableFiles = existsSync(fontsDir) ? await readdir(fontsDir) : [];
  const copyMap = new Map();

  const resolveRole = (role) => {
    const family = fontsManifest.families.find((item) => item.role === role);
    if (!family) return null;

    const faces = [];
    for (const fileEntry of family.files ?? []) {
      const fileName = path.basename(String(fileEntry.file ?? ""));
      const fullPath = path.join(fontsDir, fileName);
      if (!fileName || !existsSync(fullPath)) {
        throw new Error(
          `Arquivo de fonte não encontrado em brand/fonts/${fileName} (declarado em .brandfy/fonts.json para "${family.name}"). Baixe a fonte local antes de gerar o guia.`,
        );
      }
      copyMap.set(fileName, fullPath);
      faces.push({
        fileName,
        format: fileEntry.format || (fileName.endsWith(".woff2") ? "woff2" : "truetype"),
        weight: String(fileEntry.weight ?? "400"),
        style: fileEntry.style || "normal",
        unicodeRange: fileEntry.unicodeRange || "",
      });
    }

    if (faces.length === 0) {
      const slug = family.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const matched = availableFiles.find(
        (file) =>
          file.toLowerCase().startsWith(slug) && /\.(woff2|ttf|otf)$/i.test(file),
      );
      if (matched) {
        copyMap.set(matched, path.join(fontsDir, matched));
        faces.push({
          fileName: matched,
          format: matched.endsWith(".woff2") ? "woff2" : "truetype",
          weight: "100 900",
          style: "normal",
          unicodeRange: "",
        });
      }
    }

    const weights = extractFamilyWeights(family);
    return {
      role,
      name: family.name,
      fallback: family.fallback || "system-ui, sans-serif",
      license: family.license || "",
      licenseFile: family.licenseFile || "",
      weights: weights.length > 0 ? weights : [400],
      faces,
    };
  };

  const heading = resolveRole("heading");
  const body = resolveRole("body");
  const copyFiles = [...copyMap.entries()].map(([targetName, source]) => ({
    source,
    targetName,
  }));

  return { heading, body, copyFiles };
}

/**
 * Carrega e valida todas as fontes únicas de um projeto Brandfy.
 *
 * @param {string} projectRoot Raiz do projeto.
 * @param {{ draft?: boolean }} [options] Opções de validação.
 * @returns {Promise<object>} Dados consolidados prontos para renderização.
 */
export async function loadBrandData(projectRoot, { draft = false } = {}) {
  const palette = await readRequiredJson(
    path.join(projectRoot, "brand", "colors", "palette.json"),
    "brand/colors/palette.json",
  );
  const guide = await readRequiredJson(
    path.join(projectRoot, ".brandfy", "guide.json"),
    ".brandfy/guide.json",
  );

  const fontsPath = path.join(projectRoot, ".brandfy", "fonts.json");
  const fontsManifest = existsSync(fontsPath)
    ? await readRequiredJson(fontsPath, ".brandfy/fonts.json")
    : null;

  const pending = findPendingFields(guide);
  if (pending.length > 0 && !draft) {
    const details = pending
      .map((item) => `- ${item.field} (${item.file}): ${item.reason}`)
      .join("\n");
    throw new Error(
      `Existem pendências nos dados do guia. Preencha os campos abaixo ou use --draft para gerar um rascunho:\n${details}`,
    );
  }

  const resolvedColors = [];
  for (const [index, entry] of (guide.colors ?? []).entries()) {
    const hex = resolvePaletteToken(palette, entry.token);
    if (!hex) {
      throw new Error(
        `O token "${entry.token}" em .brandfy/guide.json (colors[${index}]) não existe em brand/colors/palette.json.`,
      );
    }
    resolvedColors.push({
      name: entry.name,
      token: entry.token,
      use: entry.use,
      hex,
    });
  }

  const logoDir = path.join(projectRoot, "brand", "logo", "svg");
  const logos = {
    icon: await readOptionalLogo(logoDir, "icon"),
    iconLight: await readOptionalLogo(logoDir, "icon-light"),
    iconDark: await readOptionalLogo(logoDir, "icon-dark"),
    logoLight: await readOptionalLogo(logoDir, "logo-light"),
    logoDark: await readOptionalLogo(logoDir, "logo-dark"),
  };

  const hasSymbol = Boolean(logos.icon || logos.iconLight || logos.iconDark);
  const hasWordmark = Boolean(logos.logoLight || logos.logoDark);
  const fonts = await resolveFonts(projectRoot, fontsManifest);

  return {
    projectRoot,
    draft,
    pending,
    palette,
    guide,
    resolvedColors,
    logos,
    hasSymbol,
    hasWordmark,
    fonts,
  };
}
