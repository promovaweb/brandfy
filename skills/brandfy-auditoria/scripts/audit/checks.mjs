/**
 * Conferências novas da auditoria: campos por preencher, texto de modelo,
 * guia desatualizado, cor fora da paleta, fonte fora da escolha, logo e
 * contraste registrado na paleta.
 *
 * Cada função recebe a raiz do projeto e acrescenta itens em linguagem
 * simples nas listas de reprovações, avisos e acertos. Nada aqui altera
 * arquivos: a auditoria só lê e devolve os achados.
 */

import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";

import {
  findExampleContacts,
  findMarkers,
  isPendingValue,
} from "./helpers.mjs";
import { runAssetChecks } from "./assets.mjs";
import { GUIDE_COMMAND, runGuideChecks } from "./guide.mjs";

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
 * Lista arquivos de uma pasta, com subpastas, filtrando pela extensão.
 *
 * @param {string} directory Pasta absoluta.
 * @param {string[]} extensions Extensões aceitas, com ponto.
 * @returns {Promise<string[]>} Caminhos absolutos ordenados.
 */
async function listRecursive(directory, extensions) {
  if (!(await exists(directory))) return [];
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listRecursive(target, extensions)));
    } else if (
      entry.isFile() &&
      extensions.some((extension) => entry.name.endsWith(extension))
    ) {
      files.push(target);
    }
  }
  return files.sort();
}

/**
 * Lê um JSON sem interromper a auditoria. Ausência e erro viram registro.
 *
 * @param {string} filePath Caminho absoluto.
 * @returns {Promise<{ data: object | null, missing: boolean, error: string | null }>}
 */
async function readJson(filePath) {
  const source = await readText(filePath);
  if (source === null) return { data: null, missing: true, error: null };
  try {
    return { data: JSON.parse(source), missing: false, error: null };
  } catch (error) {
    return { data: null, missing: false, error: error.message };
  }
}

/**
 * Varre um JSON e devolve os campos de texto vazios ou com marcador.
 *
 * @param {unknown} value Valor atual.
 * @param {string} field Caminho do campo, como colors[0].name.
 * @param {string[]} skipped Chaves ignoradas por guardarem endereço ou código.
 * @returns {string[]} Campos com problema.
 */
function pendingFields(value, field, skipped) {
  if (typeof value === "string") {
    const key = field.split(".").pop().replace(/\[\d+\]$/, "");
    if (skipped.includes(key)) return [];
    return isPendingValue(value) ? [field] : [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      pendingFields(item, `${field}[${index}]`, skipped),
    );
  }
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, item]) =>
      pendingFields(item, field ? `${field}.${key}` : key, skipped),
    );
  }
  return [];
}

/**
 * Executa as conferências novas e devolve reprovações, avisos e acertos.
 *
 * @param {{ project: string, brand: string, brandDirectory: string }} context
 * @returns {Promise<{ failures: string[], warnings: string[], passed: string[] }>}
 */
export async function runNewChecks({ project, brand, brandDirectory }) {
  const failures = [];
  const warnings = [];
  const passed = [];
  const rel = (target) => path.relative(project, target).split(path.sep).join("/");

  const guideRel = ".brandfy/guide.json";
  const fontsRel = ".brandfy/fonts.json";
  const paletteRel = `${brandDirectory}/colors/palette.json`;

  const guideFile = await readJson(path.join(project, guideRel));
  const fontsFile = await readJson(path.join(project, fontsRel));
  const paletteFile = await readJson(path.join(brand, "colors", "palette.json"));

  if (guideFile.error) {
    failures.push(
      `O arquivo ${guideRel} não é um JSON válido (${guideFile.error}). Corrija a escrita desse arquivo e rode a auditoria de novo.`,
    );
  }
  if (fontsFile.error) {
    failures.push(
      `O arquivo ${fontsRel} não é um JSON válido (${fontsFile.error}). Corrija a escrita desse arquivo e rode a auditoria de novo.`,
    );
  }
  if (paletteFile.error) {
    failures.push(
      `O arquivo ${paletteRel} não é um JSON válido (${paletteFile.error}). Corrija a escrita desse arquivo e rode a auditoria de novo.`,
    );
  }

  const guide = guideFile.data;
  const fonts = fontsFile.data;
  const palette = paletteFile.data;
  const legacyProject = guideFile.missing;

  if (legacyProject) {
    warnings.push(
      `Guia web ainda não gerado: este projeto não tem ${guideRel}. Para criar o guia, ${GUIDE_COMMAND}.`,
    );
  }

  // Campos por preencher em guide.json e fonts.json.
  if (guide) {
    const fields = pendingFields(guide, "", ["token"]);
    // O token vazio também conta como campo por preencher.
    const emptyTokens = (guide.colors ?? [])
      .map((item, index) => (!String(item?.token ?? "").trim() ? `colors[${index}].token` : null))
      .filter(Boolean);
    for (const field of [...fields, ...emptyTokens]) {
      failures.push(
        `O campo ${field} em ${guideRel} está vazio ou com texto por preencher. Preencha esse campo com o texto da marca.`,
      );
    }
    if (fields.length === 0 && emptyTokens.length === 0) {
      passed.push(`${guideRel} sem campo vazio ou com texto por preencher.`);
    }
  }
  if (fonts) {
    const fields = pendingFields(fonts, "", [
      "url",
      "licenseUrl",
      "sha256",
      "unicodeRange",
      "subset",
    ]);
    for (const field of fields) {
      failures.push(
        `O campo ${field} em ${fontsRel} está vazio ou com texto por preencher. Preencha esse campo com a fonte escolhida.`,
      );
    }
    if (fields.length === 0) {
      passed.push(`${fontsRel} sem campo vazio ou com texto por preencher.`);
    }
  }

  const brandMdPath = path.join(project, "BRAND.md");
  const brandMd = await readText(brandMdPath);
  if (brandMd !== null) {
    for (const marker of findMarkers(brandMd)) {
      failures.push(
        `O arquivo BRAND.md ainda tem o marcador ${marker}. Troque esse trecho pelo texto da marca.`,
      );
    }
  }

  // Texto de modelo e contatos de exemplo em modelos, guia e BRAND.md.
  const templateFiles = await listRecursive(path.join(brand, "templates"), [
    ".svg",
    ".html",
  ]);
  const guideHtmlPath = path.join(brand, "guide", "index.html");
  const textTargets = [...templateFiles];
  if (await exists(guideHtmlPath)) textTargets.push(guideHtmlPath);

  const guideExampleContacts = new Set();
  for (const target of textTargets) {
    const source = await readText(target);
    if (source === null) continue;
    const relative = rel(target);
    for (const marker of findMarkers(source)) {
      failures.push(
        `O arquivo ${relative} ainda tem o marcador ${marker}. Troque esse trecho pelo texto da marca antes de publicar.`,
      );
    }
    const contacts = findExampleContacts(source);
    const isGuidePiece =
      relative.includes("/templates/pecas/") ||
      relative === `${brandDirectory}/guide/index.html`;
    if (isGuidePiece) {
      for (const contact of contacts) guideExampleContacts.add(contact);
    } else {
      for (const contact of contacts) {
        warnings.push(
          `O arquivo ${relative} usa o contato de exemplo "${contact}". Troque pelo contato da marca.`,
        );
      }
    }
  }
  if (brandMd !== null) {
    for (const contact of findExampleContacts(brandMd)) {
      warnings.push(
        `O arquivo BRAND.md usa o contato de exemplo "${contact}". Troque pelo contato da marca.`,
      );
    }
  }
  if (guideExampleContacts.size > 0) {
    warnings.push(
      `As peças do guia usam contatos de exemplo de propósito (${[...guideExampleContacts].join(", ")}). Troque esses contatos pelos da marca nas peças que for publicar.`,
    );
  }

  // Logo, cor, fonte e contraste, com os logos lidos para o guia.
  const assets = await runAssetChecks({
    project, brand, brandDirectory, palette, fonts, brandMd, templateFiles, rel,
  });
  failures.push(...assets.failures);
  passed.push(...assets.passed);
  const families = assets.families;
  const logos = assets.logos;
  const logoFiles = assets.logoFiles;

  // Guia desatualizado: conteúdo primeiro, data só como aviso.
  if (guide && palette) {
    const guideResult = await runGuideChecks({
      project,
      brand,
      brandDirectory,
      guide,
      palette,
      families,
      logos,
      logoFiles,
      rel,
    });
    failures.push(...guideResult.failures);
    warnings.push(...guideResult.warnings);
  }

  return { failures, warnings, passed };
}
