/**
 * Conferência do guia desatualizado.
 *
 * A comparação principal é pelo conteúdo: cor resolvida da paleta, fonte
 * escolhida e cor do logo atual precisam aparecer em brand/guide/index.html.
 * A data dos arquivos só gera aviso, porque um clone do Git muda as datas
 * de todos os arquivos de uma vez.
 */

import { access, readFile, stat } from "node:fs/promises";
import path from "node:path";

import { extractHexColors, resolvePaletteToken } from "./helpers.mjs";

export const GUIDE_COMMAND =
  "peça ao agente ou rode build-guide.mjs, da skill brandfy-guia-pdf";

/**
 * Folga entre datas. Copiar ou clonar o projeto grava todos os arquivos em
 * poucos segundos, e essa diferença não indica guia desatualizado.
 */
const DATE_TOLERANCE_MS = 60_000;

/**
 * Informa se um caminho existe.
 *
 * @param {string} filePath Caminho absoluto.
 * @returns {Promise<boolean>}
 */
async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Lê um texto quando o arquivo existe. Devolve null na ausência.
 *
 * @param {string} filePath Caminho absoluto.
 * @returns {Promise<string | null>}
 */
async function readText(filePath) {
  try {
    return await readFile(filePath, "utf8");
  } catch {
    return null;
  }
}

/**
 * Encontra o arquivo de origem mais novo que o destino, quando houver.
 *
 * @param {string[]} sources Arquivos de origem.
 * @param {number} targetMtime Data do destino em milissegundos.
 * @returns {Promise<{ source: string, mtimeMs: number } | null>}
 */
async function newestSource(sources, targetMtime) {
  let newest = null;
  for (const source of sources) {
    if (!(await exists(source))) continue;
    const sourceStat = await stat(source);
    if (
      sourceStat.mtimeMs > targetMtime + DATE_TOLERANCE_MS &&
      (!newest || sourceStat.mtimeMs > newest.mtimeMs)
    ) {
      newest = { source, mtimeMs: sourceStat.mtimeMs };
    }
  }
  return newest;
}

/**
 * Compara o guia web com cores, fontes e logos atuais.
 *
 * @param {{
 *   project: string,
 *   brand: string,
 *   brandDirectory: string,
 *   guide: object,
 *   palette: object,
 *   families: object[],
 *   logos: Array<{ relative: string, source: string }>,
 *   logoFiles: string[],
 *   rel: (target: string) => string,
 * }} context Dados já lidos pela auditoria.
 * @returns {Promise<{ failures: string[], warnings: string[] }>}
 */
export async function runGuideChecks({
  project,
  brand,
  brandDirectory,
  guide,
  palette,
  families,
  logos,
  logoFiles,
  rel,
}) {
  const failures = [];
  const warnings = [];
  const guideRel = ".brandfy/guide.json";
  const fontsRel = ".brandfy/fonts.json";
  const paletteRel = `${brandDirectory}/colors/palette.json`;
  const guideHtmlPath = path.join(brand, "guide", "index.html");
  const guideHtml = await readText(guideHtmlPath);

  if (guideHtml === null) {
    failures.push(
      `O guia web ${brandDirectory}/guide/index.html ainda não foi gerado. Para gerar, ${GUIDE_COMMAND}.`,
    );
    return { failures, warnings };
  }

  const guideUpper = guideHtml.toUpperCase();
  for (const [index, entry] of (guide.colors ?? []).entries()) {
    const hex = resolvePaletteToken(palette, entry?.token);
    if (!hex) {
      failures.push(
        `O token ${entry?.token ?? "(vazio)"} de colors[${index}] em ${guideRel} não existe em ${paletteRel}. Corrija o token ou acrescente essa cor à paleta.`,
      );
    } else if (!guideUpper.includes(hex)) {
      failures.push(
        `A cor atual ${hex} (${entry?.name ?? entry?.token}) não aparece no guia web ${brandDirectory}/guide/index.html. Gere o guia de novo: ${GUIDE_COMMAND}.`,
      );
    }
  }

  for (const family of families) {
    const name = String(family?.name ?? "").trim();
    if (!name) continue;
    const fileNames = (family.files ?? []).map((entry) =>
      path.basename(String(entry?.file ?? "")),
    );
    const appears =
      guideHtml.includes(name) ||
      fileNames.some((file) => file && guideHtml.includes(file));
    if (!appears) {
      failures.push(
        `A fonte atual "${name}" não aparece no guia web ${brandDirectory}/guide/index.html. Gere o guia de novo: ${GUIDE_COMMAND}.`,
      );
    }
  }

  for (const logo of logos) {
    for (const hex of extractHexColors(logo.source)) {
      if (!guideUpper.includes(hex)) {
        failures.push(
          `A cor ${hex} do logo atual ${logo.relative} não aparece no guia web ${brandDirectory}/guide/index.html. Gere o guia de novo: ${GUIDE_COMMAND}.`,
        );
        break;
      }
    }
  }

  const sources = [
    path.join(brand, "colors", "palette.json"),
    path.join(project, fontsRel),
    path.join(project, guideRel),
    ...logoFiles,
  ];

  const guideStat = await stat(guideHtmlPath);
  const newest = await newestSource(sources, guideStat.mtimeMs);
  if (newest) {
    warnings.push(
      `O arquivo ${rel(newest.source)} é mais novo que o guia web ${brandDirectory}/guide/index.html. Se o conteúdo mudou, gere o guia de novo: ${GUIDE_COMMAND}.`,
    );
  }

  const piecesIndex = path.join(brand, "templates", "pecas", "pecas.json");
  const piecesHtml = path.join(brand, "templates", "pecas", "index.html");
  const piecesTarget = (await exists(piecesIndex)) ? piecesIndex : piecesHtml;
  if (await exists(piecesTarget)) {
    const piecesStat = await stat(piecesTarget);
    const newestForPieces = await newestSource(sources, piecesStat.mtimeMs);
    if (newestForPieces) {
      warnings.push(
        `O arquivo ${rel(newestForPieces.source)} é mais novo que as peças em ${brandDirectory}/templates/pecas/. Se o conteúdo mudou, exporte as peças de novo.`,
      );
    }
  }

  return { failures, warnings };
}
