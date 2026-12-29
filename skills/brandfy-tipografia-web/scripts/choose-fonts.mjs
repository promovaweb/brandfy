/**
 * Aplica o par tipográfico escolhido pela pessoa em .brandfy/fonts.json e
 * baixa os textos de licença correspondentes para brand/fonts/.
 *
 * Preenche os papéis heading e body com URLs WOFF2 diretas, subconjuntos
 * latin e latin-ext, unicodeRange, licença e SHA-256. Preserva famílias de
 * outros papéis, recusa sobrescrever escolha anterior sem --force e remove
 * somente os arquivos obsoletos listados no manifesto anterior dentro de
 * brand/fonts/ quando --force é usado.
 */

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { fetchWithRetry } from "./network.mjs";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CATALOG = path.resolve(SCRIPT_DIR, "../assets/google-fonts.json");
const WOFF2_USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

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
 * Converte o nome de uma família em slug de arquivo com hífens.
 *
 * @param {string} family Nome da família.
 * @returns {string}
 */
export function fileSlug(family) {
  return family
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Converte o nome de uma família no diretório usado pelo repositório google/fonts.
 *
 * @param {string} family Nome da família.
 * @returns {string}
 */
export function googleFontsSlug(family) {
  return family.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Interpreta os argumentos de linha de comando.
 *
 * @param {string[]} argv Argumentos recebidos após o caminho do script.
 * @returns {{
 *   pair: string,
 *   family: string,
 *   weight: number | null,
 *   body: string,
 *   bodyWeights: number[],
 *   project: string,
 *   force: boolean,
 *   catalog: string,
 * }}
 */
export function parseArguments(argv) {
  const options = {
    pair: "",
    family: "",
    weight: null,
    body: "",
    bodyWeights: [400, 500, 700],
    project: ".",
    force: false,
    catalog: DEFAULT_CATALOG,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--pair") {
      options.pair = argv[index + 1] ?? "";
      index += 1;
    } else if (argument === "--family") {
      options.family = argv[index + 1] ?? "";
      index += 1;
    } else if (argument === "--weight") {
      options.weight = Number(argv[index + 1]);
      index += 1;
    } else if (argument === "--body") {
      options.body = argv[index + 1] ?? "";
      index += 1;
    } else if (argument === "--body-weights") {
      options.bodyWeights = (argv[index + 1] ?? "")
        .split(",")
        .map((item) => Number(item.trim()))
        .filter((item) => Number.isFinite(item) && item > 0);
      index += 1;
    } else if (argument === "--project") {
      options.project = argv[index + 1] ?? ".";
      index += 1;
    } else if (argument === "--catalog") {
      options.catalog = argv[index + 1] ?? options.catalog;
      index += 1;
    } else if (argument === "--force") {
      options.force = true;
    } else {
      throw new Error(`Argumento desconhecido: ${argument}`);
    }
  }

  if (!options.pair && !options.family) {
    throw new Error(
      'Informe --pair <id> do catálogo ou --family "Nome" --weight N --body "Nome".',
    );
  }
  if (options.pair && options.family) {
    throw new Error("Use --pair ou --family, não ambos ao mesmo tempo.");
  }
  if (options.family) {
    if (!Number.isFinite(options.weight) || options.weight <= 0) {
      throw new Error("Informe um peso numérico válido com --weight N.");
    }
    if (!options.body.trim()) {
      throw new Error('Informe a fonte de texto com --body "Nome".');
    }
  }

  return options;
}

/**
 * Extrai os blocos @font-face dos subconjuntos latin e latin-ext de um CSS.
 *
 * @param {string} css Conteúdo CSS do Google Fonts.
 * @returns {Array<{ subset: string, url: string, unicodeRange: string, weight: string, style: string }>}
 */
export function parseGoogleFontsCss(css) {
  const entries = [];
  const pattern = /\/\*\s*([a-z0-9-]+)\s*\*\/\s*@font-face\s*\{([^}]+)\}/gi;
  for (const match of css.matchAll(pattern)) {
    const subset = match[1].toLowerCase();
    if (subset !== "latin" && subset !== "latin-ext") {
      continue;
    }
    const block = match[2];
    const url = block.match(/url\((https:\/\/[^)]+\.woff2)\)/i)?.[1];
    const unicodeRange =
      block.match(/unicode-range:\s*([^;]+);/i)?.[1]?.trim() ?? "";
    const weight = block.match(/font-weight:\s*([^;]+);/i)?.[1]?.trim() ?? "400";
    const style = block.match(/font-style:\s*([^;]+);/i)?.[1]?.trim() ?? "normal";
    if (url) {
      entries.push({ subset, url, unicodeRange, weight, style });
    }
  }
  return entries;
}

/**
 * Confere e baixa o texto oficial de licença da família no repositório google/fonts.
 *
 * @param {string} family Nome da família.
 * @param {typeof fetch} fetchImpl Implementação de fetch.
 * @returns {Promise<{ licenseName: string, url: string, fileName: string, text: string }>}
 */
export async function fetchFontLicense(family, fetchImpl = fetch) {
  const slug = googleFontsSlug(family);
  const candidates = [
    {
      licenseName: "SIL Open Font License 1.1",
      url: `https://raw.githubusercontent.com/google/fonts/main/ofl/${slug}/OFL.txt`,
      fileName: `${fileSlug(family)}-OFL.txt`,
    },
    {
      licenseName: "Apache License 2.0",
      url: `https://raw.githubusercontent.com/google/fonts/main/apache/${slug}/LICENSE.txt`,
      fileName: `${fileSlug(family)}-LICENSE.txt`,
    },
    {
      licenseName: "Ubuntu Font License 1.0",
      url: `https://raw.githubusercontent.com/google/fonts/main/ufl/${slug}/UFL.txt`,
      fileName: `${fileSlug(family)}-UFL.txt`,
    },
  ];

  for (const candidate of candidates) {
    const response = await fetchImpl(candidate.url);
    if (response.ok) {
      const text = await response.text();
      if (text.trim().length > 0) {
        return { ...candidate, text };
      }
    }
  }

  throw new Error(
    `Não foi possível confirmar a licença oficial de "${family}" no repositório do Google Fonts.`,
  );
}

/**
 * Resolve os arquivos WOFF2 (latin e latin-ext) e o SHA-256 de cada peso.
 *
 * @param {{
 *   family: string,
 *   weights: number[],
 *   licenseName: string,
 *   fetchImpl: typeof fetch,
 * }} params
 * @returns {Promise<object[]>}
 */
async function resolveFamilyFiles({ family, weights, licenseName, fetchImpl }) {
  const slug = fileSlug(family);
  const files = [];

  for (const weight of weights) {
    const cssUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${weight}`;
    const response = await fetchImpl(cssUrl, {
      headers: { "User-Agent": WOFF2_USER_AGENT },
    });
    if (!response.ok) {
      throw new Error(
        `A família "${family}" no peso ${weight} não foi encontrada no Google Fonts (HTTP ${response.status}).`,
      );
    }

    const css = await response.text();
    const subsets = parseGoogleFontsCss(css);
    if (subsets.length === 0) {
      throw new Error(
        `Nenhum subconjunto latin/latin-ext WOFF2 encontrado para "${family}" peso ${weight}.`,
      );
    }

    for (const item of subsets) {
      const fontResponse = await fetchImpl(item.url);
      if (!fontResponse.ok) {
        throw new Error(
          `Falha ao baixar ${item.url} para calcular SHA-256 (HTTP ${fontResponse.status}).`,
        );
      }
      const bytes = Buffer.from(await fontResponse.arrayBuffer());
      const sha256 = createHash("sha256").update(bytes).digest("hex");

      files.push({
        file: `${slug}-${weight}-${item.subset}.woff2`,
        url: item.url,
        format: "woff2",
        style: item.style,
        weight: String(weight),
        subset: item.subset,
        unicodeRange: item.unicodeRange,
        license: licenseName,
        sha256,
      });
    }
  }

  return files;
}

/**
 * Define o fallback tipográfico adequado para a família.
 *
 * @param {string} family Nome da família.
 * @returns {string}
 */
function fallbackFor(family) {
  if (SERIF_FAMILIES.has(family) || /\bserif\b/i.test(family)) {
    return "Georgia, serif";
  }
  return "system-ui, -apple-system, sans-serif";
}

/**
 * Verifica se um caminho resolvido está estritamente dentro de um diretório base.
 *
 * @param {string} baseDir Diretório base permitido.
 * @param {string} targetPath Caminho candidato.
 * @returns {boolean}
 */
function isInsideDirectory(baseDir, targetPath) {
  const relative = path.relative(baseDir, targetPath);
  return Boolean(relative) && !relative.startsWith("..") && !path.isAbsolute(relative);
}

/**
 * Coleta os caminhos absolutos (restritos a brand/fonts/) dos arquivos WOFF2 e
 * licenças declarados em uma lista de famílias do manifesto.
 *
 * @param {object[]} families Entradas de família do manifesto.
 * @param {string} projectDir Raiz do projeto.
 * @param {string} fontsDir Caminho absoluto de brand/fonts/.
 * @returns {Set<string>}
 */
function collectManagedFontPaths(families, projectDir, fontsDir) {
  const paths = new Set();
  for (const family of families ?? []) {
    if (typeof family.licenseFile === "string" && family.licenseFile.trim()) {
      const resolvedLicense = path.resolve(projectDir, family.licenseFile);
      if (isInsideDirectory(fontsDir, resolvedLicense)) {
        paths.add(resolvedLicense);
      }
    }
    for (const file of family.files ?? []) {
      if (typeof file.file === "string" && file.file.trim()) {
        const resolvedFile = path.resolve(fontsDir, file.file);
        if (isInsideDirectory(fontsDir, resolvedFile)) {
          paths.add(resolvedFile);
        }
      }
    }
  }
  return paths;
}

/**
 * Atualiza .brandfy/fonts.json com os papéis heading e body, grava as licenças
 * e limpa arquivos obsoletos declarados no manifesto anterior ao usar --force.
 *
 * @param {{
 *   pair?: string,
 *   family?: string,
 *   weight?: number | null,
 *   body?: string,
 *   bodyWeights?: number[],
 *   project?: string,
 *   force?: boolean,
 *   catalog?: string,
 *   fetchImpl?: typeof fetch,
 * }} params
 * @returns {Promise<{
 *   manifestPath: string,
 *   licenseFiles: string[],
 *   removedFiles: string[],
 *   manifest: object,
 * }>}
 */
export async function chooseFonts({
  pair = "",
  family = "",
  weight = null,
  body = "",
  bodyWeights = [400, 500, 700],
  project = ".",
  force = false,
  catalog = DEFAULT_CATALOG,
  fetchImpl: baseFetch = fetch,
}) {
  const fetchImpl = (url, init) =>
    fetchWithRetry(url, init, { fetchImpl: baseFetch });
  const projectDir = path.resolve(project);
  const manifestPath = path.join(projectDir, ".brandfy", "fonts.json");
  const fontsDir = path.join(projectDir, "brand", "fonts");

  let existingManifest = { schemaVersion: 1, families: [] };
  if (existsSync(manifestPath)) {
    existingManifest = JSON.parse(await readFile(manifestPath, "utf8"));
  }

  const existingFamilies = existingManifest.families ?? [];
  const replacedFamilies = existingFamilies.filter(
    (item) => item.role === "heading" || item.role === "body",
  );
  if (replacedFamilies.length > 0 && !force) {
    throw new Error(
      `Já existe uma escolha de tipografia em ${manifestPath}. Use --force para substituir heading e body.`,
    );
  }

  let titleSpec;
  let bodySpec;
  let pairId = null;

  if (pair) {
    const catalogData = JSON.parse(await readFile(path.resolve(catalog), "utf8"));
    const found = (catalogData.pairs ?? []).find((item) => item.id === pair);
    if (!found) {
      throw new Error(`Par "${pair}" não encontrado no catálogo de fontes.`);
    }
    pairId = found.id;
    titleSpec = found.title;
    bodySpec = found.body;
  } else {
    titleSpec = { family, weight };
    bodySpec = { family: body, weights: bodyWeights };
  }

  const titleLicense = await fetchFontLicense(titleSpec.family, fetchImpl);
  const bodyLicense =
    bodySpec.family === titleSpec.family
      ? titleLicense
      : await fetchFontLicense(bodySpec.family, fetchImpl);

  const titleFiles = await resolveFamilyFiles({
    family: titleSpec.family,
    weights: [titleSpec.weight],
    licenseName: titleLicense.licenseName,
    fetchImpl,
  });

  const bodyFiles = await resolveFamilyFiles({
    family: bodySpec.family,
    weights: bodySpec.weights,
    licenseName: bodyLicense.licenseName,
    fetchImpl,
  });

  const preserved = existingFamilies.filter(
    (item) => item.role !== "heading" && item.role !== "body",
  );

  const headingEntry = {
    role: "heading",
    name: titleSpec.family,
    fallback: fallbackFor(titleSpec.family),
    source: "Google Fonts",
    license: titleLicense.licenseName,
    licenseUrl: titleLicense.url,
    licenseFile: path.posix.join("brand/fonts", titleLicense.fileName),
    files: titleFiles,
  };

  const bodyEntry = {
    role: "body",
    name: bodySpec.family,
    fallback: fallbackFor(bodySpec.family),
    source: "Google Fonts",
    license: bodyLicense.licenseName,
    licenseUrl: bodyLicense.url,
    licenseFile: path.posix.join("brand/fonts", bodyLicense.fileName),
    files: bodyFiles,
  };

  const nextFamilies = [headingEntry, bodyEntry, ...preserved];
  const manifest = {
    ...existingManifest,
    schemaVersion: existingManifest.schemaVersion ?? 1,
    ...(pairId ? { selectedPair: pairId } : {}),
    families: nextFamilies,
  };
  if (!pairId && "selectedPair" in manifest) {
    delete manifest.selectedPair;
  }

  await mkdir(path.dirname(manifestPath), { recursive: true });
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  await mkdir(fontsDir, { recursive: true });
  const licenseFiles = [];
  const writtenLicenses = new Set();
  for (const license of [titleLicense, bodyLicense]) {
    if (writtenLicenses.has(license.fileName)) {
      continue;
    }
    const target = path.join(fontsDir, license.fileName);
    await writeFile(target, license.text, "utf8");
    writtenLicenses.add(license.fileName);
    licenseFiles.push(target);
  }

  const removedFiles = [];
  if (force && replacedFamilies.length > 0) {
    const previousPaths = collectManagedFontPaths(
      replacedFamilies,
      projectDir,
      fontsDir,
    );
    const activePaths = collectManagedFontPaths(
      nextFamilies,
      projectDir,
      fontsDir,
    );
    for (const candidate of previousPaths) {
      if (!activePaths.has(candidate) && existsSync(candidate)) {
        await unlink(candidate);
        removedFiles.push(candidate);
      }
    }
  }

  return { manifestPath, licenseFiles, removedFiles, manifest };
}

async function main() {
  const args = parseArguments(process.argv.slice(2));
  const result = await chooseFonts(args);
  console.log(`Manifesto atualizado em ${result.manifestPath}.`);
  console.log(`Licenças salvas: ${result.licenseFiles.join(", ")}.`);
  if (result.removedFiles.length > 0) {
    console.log(
      `Arquivos antigos removidos de brand/fonts/: ${result.removedFiles.map((file) => path.basename(file)).join(", ")}.`,
    );
  }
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
