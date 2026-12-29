/**
 * Gera o guia da marca em versão web (brand/guide/index.html), PDF 16:9
 * (brand/brand-guide.pdf) e blocos sincronizados em BRAND.md a partir das
 * mesmas fontes únicas: palette.json, fonts.json, logos SVG e guide.json.
 *
 * Uso:
 *   node skills/brandfy-guia-pdf/scripts/build-guide.mjs --project . [--draft] [--no-pdf]
 */

import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { deriveTheme } from "./guide/color.mjs";
import { loadBrandData } from "./guide/data.mjs";
import { buildGuideSections, renderGuideDocument } from "./guide/pages.mjs";
import { syncBrandMd } from "./guide/brand-md.mjs";
import {
  findChrome,
  missingChromeMessage,
  renderPdfWithChrome,
} from "./guide/pdf.mjs";
import { prepareStandaloneSvg } from "./guide/svg.mjs";

const SKILL_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const DEFAULT_CSS_PATH = path.join(SKILL_ROOT, "assets", "guide", "guia.css");

/**
 * Interpreta os argumentos de linha de comando.
 *
 * @param {string[]} argv Argumentos recebidos após o caminho do script.
 * @returns {{ project: string, draft: boolean, noPdf: boolean }}
 */
export function parseArguments(argv) {
  const options = {
    project: ".",
    draft: false,
    noPdf: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--project") {
      const next = argv[index + 1];
      if (!next) {
        throw new Error("Informe o diretório do projeto após --project.");
      }
      options.project = next;
      index += 1;
    } else if (arg === "--draft") {
      options.draft = true;
    } else if (arg === "--no-pdf") {
      options.noPdf = true;
    } else {
      throw new Error(`Argumento desconhecido: ${arg}`);
    }
  }

  return options;
}

/**
 * Escreve os arquivos locais da pasta brand/guide/arquivos/ e devolve a lista
 * publicada na tabela final do guia.
 *
 * @param {object} data Dados consolidados da marca.
 * @param {string} filesDir Caminho de brand/guide/arquivos/.
 * @returns {Promise<Array<{ usage: string, format: string, fileName: string }>>}
 */
async function writeDownloadableFiles(data, filesDir) {
  await mkdir(filesDir, { recursive: true });
  const files = [];

  if (data.logos.logoLight) {
    await writeFile(
      path.join(filesDir, "logo-claro.svg"),
      prepareStandaloneSvg(data.logos.logoLight.content, data.logos.logoLight.file),
      "utf8",
    );
    files.push({
      usage: "Site e aplicativo",
      format: "SVG",
      fileName: "logo-claro.svg",
    });
  }

  if (data.logos.logoDark) {
    await writeFile(
      path.join(filesDir, "logo-escuro.svg"),
      prepareStandaloneSvg(data.logos.logoDark.content, data.logos.logoDark.file),
      "utf8",
    );
    files.push({
      usage: "Fundo escuro",
      format: "SVG",
      fileName: "logo-escuro.svg",
    });
  }

  const iconAsset = data.logos.icon ?? data.logos.iconLight ?? data.logos.iconDark;
  if (iconAsset) {
    await writeFile(
      path.join(filesDir, "icone.svg"),
      prepareStandaloneSvg(iconAsset.content, iconAsset.file),
      "utf8",
    );
    files.push({
      usage: "Avatar e favicon",
      format: "SVG",
      fileName: "icone.svg",
    });
  }

  const tokensPath = path.join(data.projectRoot, "brand", "tokens.json");
  const colorsPayload = existsSync(tokensPath)
    ? await readFile(tokensPath, "utf8")
    : `${JSON.stringify(data.palette, null, 2)}\n`;
  await writeFile(path.join(filesDir, "cores.json"), colorsPayload, "utf8");
  files.push({
    usage: "Cores para sistemas",
    format: "JSON",
    fileName: "cores.json",
  });

  return files;
}

/**
 * Executa a geração completa do guia da marca (web, PDF e BRAND.md).
 *
 * @param {{
 *   project?: string,
 *   draft?: boolean,
 *   noPdf?: boolean,
 *   env?: NodeJS.ProcessEnv,
 *   findChromeImpl?: typeof findChrome,
 *   renderPdfImpl?: typeof renderPdfWithChrome,
 * }} [options] Opções de execução.
 * @returns {Promise<{
 *   exitCode: number,
 *   webPath: string,
 *   pdfPath: string | null,
 *   brandMd: object,
 *   sections: string[],
 *   warning: string | null,
 * }>}
 */
export async function buildGuide({
  project = ".",
  draft = false,
  noPdf = false,
  env = process.env,
  findChromeImpl = findChrome,
  renderPdfImpl = renderPdfWithChrome,
} = {}) {
  const projectRoot = path.resolve(project);
  const data = await loadBrandData(projectRoot, { draft });
  const theme = deriveTheme(data.palette);
  const css = await readFile(DEFAULT_CSS_PATH, "utf8");

  const guideDir = path.join(projectRoot, "brand", "guide");
  const fontsDir = path.join(guideDir, "fontes");
  const filesDir = path.join(guideDir, "arquivos");
  const webPath = path.join(guideDir, "index.html");
  const pdfPath = path.join(projectRoot, "brand", "brand-guide.pdf");

  await mkdir(fontsDir, { recursive: true });
  for (const fontFile of data.fonts.copyFiles) {
    await copyFile(fontFile.source, path.join(fontsDir, fontFile.targetName));
  }

  const downloadableFiles = await writeDownloadableFiles(data, filesDir);
  const { sections, navLogoHtml } = buildGuideSections(
    data,
    theme,
    downloadableFiles,
  );

  const chromePath = noPdf ? null : findChromeImpl({ env });
  const willBuildPdf = !noPdf && Boolean(chromePath);

  const webHtml = renderGuideDocument({
    mode: "web",
    brandName: data.guide.name,
    draft,
    hasPdfDownload: willBuildPdf || existsSync(pdfPath),
    theme,
    fonts: data.fonts,
    css,
    sections,
    navLogoHtml,
  });
  await writeFile(webPath, webHtml, "utf8");

  const brandMd = await syncBrandMd(projectRoot, data, downloadableFiles);

  if (noPdf) {
    return {
      exitCode: 0,
      webPath,
      pdfPath: null,
      brandMd,
      sections: sections.map((s) => s.id),
      warning: brandMd.warning,
    };
  }

  if (!chromePath) {
    return {
      exitCode: 2,
      webPath,
      pdfPath: null,
      brandMd,
      sections: sections.map((s) => s.id),
      warning: missingChromeMessage(),
    };
  }

  const deckPath = path.join(guideDir, ".deck-pdf.html");
  try {
    const pdfHtml = renderGuideDocument({
      mode: "pdf",
      brandName: data.guide.name,
      draft,
      hasPdfDownload: false,
      theme,
      fonts: data.fonts,
      css,
      sections,
      navLogoHtml,
    });
    await writeFile(deckPath, pdfHtml, "utf8");
    renderPdfImpl({ chromePath, htmlPath: deckPath, pdfPath });
  } finally {
    await rm(deckPath, { force: true });
  }

  return {
    exitCode: 0,
    webPath,
    pdfPath,
    brandMd,
    sections: sections.map((s) => s.id),
    warning: brandMd.warning,
  };
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const result = await buildGuide(options);

  if (result.brandMd.warning) {
    console.error(result.brandMd.warning);
  }

  if (result.exitCode === 2) {
    console.error(result.warning);
    process.exitCode = 2;
    return;
  }

  console.log(`Guia web gerado em ${result.webPath}.`);
  if (result.pdfPath) {
    console.log(`Guia PDF gerado em ${result.pdfPath}.`);
  }
  console.log(`BRAND.md atualizado em ${result.brandMd.path}.`);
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
