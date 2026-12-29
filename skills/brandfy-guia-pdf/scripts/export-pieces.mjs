/**
 * Exporta as peças de exemplo da marca em PNG no tamanho real de cada canal
 * para brand/templates/pecas/, gera o manifesto pecas.json e cria uma página
 * index.html local para visualização e download.
 *
 * Uso:
 *   node skills/brandfy-guia-pdf/scripts/export-pieces.mjs --project . [--only posts,stories] [--draft]
 */

import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { deriveTheme } from "./guide/color.mjs";
import { loadBrandData } from "./guide/data.mjs";
import { findChrome } from "./guide/pdf.mjs";
import { buildExportablePieces, renderPieceBox } from "./guide/pieces.mjs";
import { escapeHtml, prepareInlineSvg } from "./guide/svg.mjs";

const SKILL_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const DEFAULT_CSS_PATH = path.join(SKILL_ROOT, "assets", "guide", "guia.css");
const MAX_CONCURRENCY = 3;

export const VALID_CHANNELS = [
  "posts",
  "carrossel",
  "stories",
  "videos",
  "apresentacao",
  "email",
  "cartao",
  "papelaria",
  "site",
  "avatar",
];

/**
 * Interpreta os argumentos da linha de comando.
 *
 * @param {string[]} argv Argumentos recebidos após o caminho do script.
 * @returns {{ project: string, only: string[] | null, draft: boolean }}
 */
export function parseArguments(argv) {
  const options = {
    project: ".",
    only: null,
    draft: false,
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
    } else if (arg === "--only") {
      const next = argv[index + 1];
      if (!next) {
        throw new Error(
          `Informe ao menos um canal após --only (${VALID_CHANNELS.join(", ")}).`,
        );
      }
      const channels = next
        .split(",")
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean);
      if (channels.length === 0) {
        throw new Error(
          `Informe ao menos um canal válido após --only (${VALID_CHANNELS.join(", ")}).`,
        );
      }
      for (const ch of channels) {
        if (!VALID_CHANNELS.includes(ch)) {
          throw new Error(
            `Canal desconhecido em --only: "${ch}". Canais aceitos: ${VALID_CHANNELS.join(", ")}.`,
          );
        }
      }
      options.only = [...new Set(channels)];
      index += 1;
    } else if (arg === "--draft") {
      options.draft = true;
    } else {
      throw new Error(`Argumento desconhecido: ${arg}`);
    }
  }

  return options;
}

/**
 * Filtra a lista de peças pelos canais solicitados em --only.
 *
 * @param {Array<object>} pieces Catálogo completo de peças.
 * @param {string[] | null} only Canais solicitados ou null para todos.
 * @returns {Array<object>}
 */
export function filterPieces(pieces, only) {
  if (!only || only.length === 0) return pieces;
  const allowed = new Set(only);
  return pieces.filter((item) => allowed.has(item.channel));
}

/**
 * Mensagem clara exibida quando nenhum Chrome ou Chromium é encontrado.
 *
 * @returns {string}
 */
export function missingChromeForPiecesMessage() {
  return [
    "Nenhum Chrome ou Chromium foi encontrado para exportar as peças em PNG.",
    "Instale o Google Chrome ou Chromium (por exemplo: sudo apt install chromium, brew install --cask google-chrome, ou npx playwright install chromium)",
    "ou informe o caminho do executável na variável BRANDFY_CHROME e rode o comando novamente.",
  ].join(" ");
}

/**
 * Monta os blocos @font-face locais apontando para o diretório temporário de fontes.
 *
 * @param {{ heading: object | null, body: object | null }} fonts
 * @returns {string}
 */
function buildFontFaceCss(fonts) {
  const rules = [];
  const emitFamily = (alias, family) => {
    if (!family) return;
    for (const face of family.faces ?? []) {
      const range = face.unicodeRange
        ? `unicode-range:${face.unicodeRange};`
        : "";
      rules.push(
        `@font-face{font-family:"${alias}";src:url("fontes/${encodeURI(face.fileName)}") format("${face.format}");font-weight:${face.weight};font-style:${face.style};font-display:block;${range}}`,
      );
    }
  };
  emitFamily("Marca Titulo", fonts.heading);
  emitFamily("Marca Texto", fonts.body ?? fonts.heading);
  return rules.join("\n");
}

/**
 * Monta as variáveis CSS do tema e das fontes para renderização da peça.
 *
 * @param {object} theme
 * @param {{ heading: object | null, body: object | null }} fonts
 * @returns {string}
 */
function buildRootVariables(theme, fonts) {
  const headingFallback = fonts.heading?.fallback || "system-ui, sans-serif";
  const bodyFallback =
    fonts.body?.fallback || fonts.heading?.fallback || "system-ui, sans-serif";
  const headingFamily = fonts.heading
    ? `"Marca Titulo", ${headingFallback}`
    : headingFallback;
  const bodyFamily =
    fonts.body || fonts.heading
      ? `"Marca Texto", ${bodyFallback}`
      : bodyFallback;
  const headingWeight =
    fonts.heading?.weights?.length > 0
      ? Math.max(...fonts.heading.weights)
      : 800;

  return [
    ":root{",
    `--papel:${theme.paper};`,
    `--suave:${theme.soft};`,
    `--tinta:${theme.ink};`,
    `--tinta2:${theme.inkMuted};`,
    `--linha:${theme.border};`,
    `--fundo:${theme.darkSurface};`,
    `--claro:${theme.lightText};`,
    `--claro2:${theme.lightMuted};`,
    `--acento:${theme.accentSurface};`,
    `--sobre-acento:${theme.onAccent};`,
    `--secundaria:${theme.secondarySurface};`,
    `--sobre-secundaria:${theme.onSecondary};`,
    `--ft:${headingFamily};`,
    `--fc:${bodyFamily};`,
    `--fw-tit:${headingWeight};`,
    "}",
  ].join("");
}

/**
 * Monta o HTML isolado de uma peça para captura em PNG no tamanho exato.
 *
 * @param {{ piece: object, theme: object, fonts: object, css: string }} params
 * @returns {string}
 */
function renderStandalonePieceHtml({ piece, theme, fonts, css }) {
  const rootCss = buildRootVariables(theme, fonts);
  const fontFaceCss = buildFontFaceCss(fonts);
  const overrideCss = [
    `html,body{margin:0;padding:0;width:${piece.width}px;height:${piece.height}px;overflow:hidden;background:${piece.bg};}`,
    `.peca{width:${piece.width}px;height:${piece.height}px;border-radius:0;}`,
  ].join("");

  return [
    "<!doctype html>",
    '<html lang="pt-BR">',
    "<head>",
    '<meta charset="utf-8">',
    `<title>${escapeHtml(piece.title)}</title>`,
    `<style>\n${rootCss}\n${fontFaceCss}\n${css}\n${overrideCss}\n</style>`,
    "</head>",
    `<body>${renderPieceBox(piece)}</body>`,
    "</html>",
  ].join("");
}

/**
 * Captura uma peça em PNG com Chrome/Chromium em modo headless.
 *
 * @param {{
 *   chromePath: string,
 *   htmlPath: string,
 *   pngPath: string,
 *   width: number,
 *   height: number,
 * }} params
 * @returns {Promise<void>}
 */
export function renderPngWithChrome({
  chromePath,
  htmlPath,
  pngPath,
  width,
  height,
}) {
  return new Promise((resolve, reject) => {
    const fileUrl = pathToFileURL(path.resolve(htmlPath)).href;
    const isHeadlessShell = /headless.?shell/i.test(path.basename(chromePath));
    const args = [
      isHeadlessShell ? "--headless" : "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--allow-file-access-from-files",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      `--window-size=${width},${height}`,
      `--screenshot=${path.resolve(pngPath)}`,
      fileUrl,
    ];

    const child = spawn(chromePath, args, {
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stderr = "";
    let stdout = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`Tempo esgotado ao exportar ${path.basename(pngPath)}.`));
    }, 60_000);

    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(
        new Error(
          `Não foi possível executar o navegador (${chromePath}): ${error.message}`,
        ),
      );
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0 || !existsSync(pngPath)) {
        const details = (stderr || stdout).trim();
        reject(
          new Error(
            `O navegador falhou ao exportar ${path.basename(pngPath)} (código ${code ?? "desconhecido"})${details ? `: ${details}` : "."}`,
          ),
        );
        return;
      }
      resolve();
    });
  });
}

/**
 * Executa tarefas assíncronas com limite fixo de concorrência.
 *
 * @template T
 * @param {T[]} items Itens a processar.
 * @param {number} limit Máximo de execuções simultâneas.
 * @param {(item: T) => Promise<void>} worker Função executora.
 * @returns {Promise<void>}
 */
async function runWithConcurrency(items, limit, worker) {
  let cursor = 0;
  const runners = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (cursor < items.length) {
        const current = items[cursor];
        cursor += 1;
        await worker(current);
      }
    },
  );
  await Promise.all(runners);
}

/**
 * Monta o objeto do manifesto pecas.json.
 *
 * @param {string} brandName Nome oficial da marca.
 * @param {Array<object>} pieces Peças exportadas.
 * @returns {object}
 */
export function buildManifest(brandName, pieces) {
  return {
    brand: brandName,
    pieces: pieces.map((item) => ({
      id: item.id,
      channel: item.channel,
      channelLabel: item.channelLabel,
      title: item.title,
      file: item.fileName,
      width: item.width,
      height: item.height,
      usage: item.usage,
    })),
  };
}

/**
 * Gera a página local index.html na pasta brand/templates/pecas/ para ver e
 * baixar todas as peças exportadas em PNG, usando as fontes da própria marca
 * em quatro colunas nas telas largas.
 *
 * @param {{ brandName: string, theme: object, fonts?: object, pieces: Array<object> }} params
 * @returns {string}
 */
export function buildGalleryHtml({ brandName, theme, fonts = null, pieces }) {
  const groups = new Map();
  for (const piece of pieces) {
    if (!groups.has(piece.channelLabel)) {
      groups.set(piece.channelLabel, []);
    }
    groups.get(piece.channelLabel).push(piece);
  }

  const sectionsHtml = [...groups.entries()]
    .map(([label, items]) => {
      const cards = items
        .map(
          (item) =>
            `<article class="card"><div class="thumb"><img src="${encodeURI(item.fileName)}" alt="${escapeHtml(`${item.title} (${item.channelLabel})`)}" width="${item.width}" height="${item.height}" loading="lazy"></div><div class="info"><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.usage)}</p><div class="meta"><span>${item.width} × ${item.height} px</span><a href="${encodeURI(item.fileName)}" download>Baixar PNG</a></div></div></article>`,
        )
        .join("");
      return `<section class="grupo"><h2>${escapeHtml(label)}</h2><div class="grade">${cards}</div></section>`;
    })
    .join("");

  const fontFaceCss = fonts ? buildFontFaceCss(fonts) : "";
  const rootCss = fonts ? buildRootVariables(theme, fonts) : "";
  const headingFont = fonts ? "var(--ft)" : "system-ui,-apple-system,sans-serif";
  const bodyFont = fonts ? "var(--fc)" : "system-ui,-apple-system,sans-serif";
  const headingWeight = fonts ? "var(--fw-tit, 800)" : "800";

  const css = [
    rootCss,
    fontFaceCss,
    "*{box-sizing:border-box;margin:0}",
    `body{font:400 16px/1.5 ${bodyFont};background:${theme.soft};color:${theme.ink};padding:clamp(24px,4vw,56px)}`,
    "header{max-width:1440px;margin:0 auto 44px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:16px}",
    `h1,h2,h3{font-family:${headingFont};font-weight:${headingWeight}}`,
    "h1{font-size:clamp(30px,4vw,48px);line-height:1.08;letter-spacing:-0.03em}",
    `header p{color:${theme.inkMuted}}`,
    "main{max-width:1440px;margin:0 auto;display:grid;gap:52px}",
    ".grupo h2{font-size:26px;margin-bottom:20px;letter-spacing:-0.02em}",
    ".grade{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:24px}",
    "@media(max-width:1100px){.grade{grid-template-columns:repeat(2,minmax(0,1fr))}}",
    "@media(max-width:600px){.grade{grid-template-columns:minmax(0,1fr)}}",
    `.card{background:${theme.paper};border:1px solid ${theme.border};border-radius:14px;overflow:hidden;display:flex;flex-direction:column}`,
    `.thumb{background:${theme.soft};padding:16px;display:grid;place-items:center;aspect-ratio:4/3}`,
    ".thumb img{max-width:100%;max-height:100%;width:auto;height:auto;border-radius:6px;display:block}",
    ".info{padding:18px;display:flex;flex-direction:column;gap:8px;flex:1}",
    ".info h3{font-size:18px;line-height:1.2}",
    `.info p{font-size:14px;color:${theme.inkMuted}}`,
    ".meta{margin-top:auto;padding-top:12px;display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:14px}",
    `.meta a{background:${theme.darkSurface};color:${theme.lightText};text-decoration:none;font-family:${headingFont};font-weight:700;padding:8px 14px;border-radius:999px;white-space:nowrap}`,
  ]
    .filter(Boolean)
    .join("\n");

  return [
    "<!doctype html>",
    '<html lang="pt-BR">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="robots" content="noindex">',
    `<title>Peças da marca ${escapeHtml(brandName)}</title>`,
    `<style>\n${css}\n</style>`,
    "</head>",
    `<body><header><h1>Peças da marca ${escapeHtml(brandName)}</h1><p>${pieces.length} arquivos PNG prontos para visualizar e baixar.</p></header><main>${sectionsHtml}</main></body>`,
    "</html>",
    "",
  ].join("");
}

/**
 * Executa a exportação em PNG das peças selecionadas.
 *
 * @param {{
 *   project?: string,
 *   only?: string[] | null,
 *   draft?: boolean,
 *   env?: NodeJS.ProcessEnv,
 *   findChromeImpl?: typeof findChrome,
 *   renderPngImpl?: typeof renderPngWithChrome,
 * }} [options]
 * @returns {Promise<{
 *   exitCode: number,
 *   outputDir: string,
 *   manifestPath: string | null,
 *   galleryPath: string | null,
 *   exported: Array<object>,
 *   warning: string | null,
 * }>}
 */
export async function exportPieces({
  project = ".",
  only = null,
  draft = false,
  env = process.env,
  findChromeImpl = findChrome,
  renderPngImpl = renderPngWithChrome,
} = {}) {
  const projectRoot = path.resolve(project);
  const data = await loadBrandData(projectRoot, { draft });
  const theme = deriveTheme(data.palette);
  const css = await readFile(DEFAULT_CSS_PATH, "utf8");

  let svgCounter = 0;
  const inlineSvg = (asset, tag, { ariaLabel = "", decorative = false } = {}) => {
    if (!asset?.content) return "";
    svgCounter += 1;
    return prepareInlineSvg(asset.content, {
      prefix: `bfp_${tag}_${svgCounter}_`,
      ariaLabel,
      decorative,
      label: asset.file,
    });
  };

  const allPieces = buildExportablePieces({
    data,
    theme,
    inlineSvg,
    escapeHtml,
  });
  const selected = filterPieces(allPieces, only);

  const outputDir = path.join(projectRoot, "brand", "templates", "pecas");
  const chromePath = findChromeImpl({ env });

  if (!chromePath) {
    return {
      exitCode: 2,
      outputDir,
      manifestPath: null,
      galleryPath: null,
      exported: [],
      warning: missingChromeForPiecesMessage(),
    };
  }

  const workDir = path.join(outputDir, ".render-tmp");
  const workFontsDir = path.join(workDir, "fontes");
  await mkdir(workFontsDir, { recursive: true });

  try {
    for (const fontFile of data.fonts.copyFiles) {
      await copyFile(
        fontFile.source,
        path.join(workFontsDir, fontFile.targetName),
      );
    }

    await runWithConcurrency(selected, MAX_CONCURRENCY, async (piece) => {
      const htmlPath = path.join(workDir, `${piece.id}.html`);
      const pngPath = path.join(outputDir, piece.fileName);
      const html = renderStandalonePieceHtml({
        piece,
        theme,
        fonts: data.fonts,
        css,
      });
      await writeFile(htmlPath, html, "utf8");
      await renderPngImpl({
        chromePath,
        htmlPath,
        pngPath,
        width: piece.width,
        height: piece.height,
      });
    });
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }

  const manifest = buildManifest(data.guide.name, selected);
  const manifestPath = path.join(outputDir, "pecas.json");
  await writeFile(
    manifestPath,
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );

  const galleryFontsDir = path.join(outputDir, "fontes");
  await mkdir(galleryFontsDir, { recursive: true });
  for (const fontFile of data.fonts.copyFiles) {
    await copyFile(
      fontFile.source,
      path.join(galleryFontsDir, fontFile.targetName),
    );
  }

  const galleryPath = path.join(outputDir, "index.html");
  await writeFile(
    galleryPath,
    buildGalleryHtml({
      brandName: data.guide.name,
      theme,
      fonts: data.fonts,
      pieces: selected,
    }),
    "utf8",
  );

  return {
    exitCode: 0,
    outputDir,
    manifestPath,
    galleryPath,
    exported: manifest.pieces,
    warning: null,
  };
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const result = await exportPieces(options);

  if (result.exitCode === 2) {
    console.error(result.warning);
    process.exitCode = 2;
    return;
  }

  console.log(
    `${result.exported.length} peças exportadas em ${result.outputDir}.`,
  );
  console.log(`Manifesto salvo em ${result.manifestPath}.`);
  console.log(`Galeria salva em ${result.galleryPath}.`);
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
