/**
 * Localiza o Chrome ou Chromium da máquina e desenha um SVG em PNG com fundo
 * transparente. A busca do navegador é a mesma da skill brandfy-guia-pdf; o
 * arquivo é repetido aqui porque cada skill funciona sozinha.
 */

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Procura binários de Chromium no cache local do Playwright, dando preferência
 * à revisão mais recente.
 *
 * @param {string} cacheRoot Diretório raiz do cache do Playwright.
 * @param {NodeJS.Platform} platform Sistema operacional.
 * @returns {string | null}
 */
function findInPlaywrightCache(cacheRoot, platform) {
  if (!cacheRoot || !existsSync(cacheRoot)) return null;

  let entries;
  try {
    entries = readdirSync(cacheRoot);
  } catch {
    return null;
  }

  const dirs = entries
    .filter((name) => /^chromium(?:_headless_shell)?-\d+$/i.test(name))
    .sort((a, b) => {
      const revA = Number(a.split("-").pop()) || 0;
      const revB = Number(b.split("-").pop()) || 0;
      if (revB !== revA) return revB - revA;
      // Prefere headless shell quando disponível na mesma revisão
      return a.includes("headless") ? -1 : 1;
    });

  for (const dir of dirs) {
    const dirPath = path.join(cacheRoot, dir);
    let subEntries;
    try {
      subEntries = readdirSync(dirPath);
    } catch {
      continue;
    }

    for (const sub of subEntries) {
      const subPath = path.join(dirPath, sub);
      const candidates =
        platform === "win32"
          ? [
              path.join(subPath, "chrome-headless-shell.exe"),
              path.join(subPath, "headless_shell.exe"),
              path.join(subPath, "chrome.exe"),
            ]
          : platform === "darwin"
            ? [
                path.join(subPath, "chrome-headless-shell"),
                path.join(subPath, "headless_shell"),
                path.join(
                  subPath,
                  "Chromium.app",
                  "Contents",
                  "MacOS",
                  "Chromium",
                ),
                path.join(
                  subPath,
                  "Google Chrome for Testing.app",
                  "Contents",
                  "MacOS",
                  "Google Chrome for Testing",
                ),
              ]
            : [
                path.join(subPath, "chrome-headless-shell"),
                path.join(subPath, "headless_shell"),
                path.join(subPath, "chrome"),
              ];

      for (const candidate of candidates) {
        if (existsSync(candidate)) return candidate;
      }
    }
  }

  return null;
}

/**
 * Procura um executável no PATH do sistema.
 *
 * @param {string[]} names Nomes dos executáveis.
 * @param {NodeJS.ProcessEnv} env Variáveis de ambiente.
 * @param {NodeJS.Platform} platform Sistema operacional.
 * @returns {string | null}
 */
function findInPath(names, env, platform) {
  const pathValue = env.PATH || env.Path || "";
  const dirs = pathValue.split(path.delimiter).filter(Boolean);
  const suffixes = platform === "win32" ? [".exe", ".cmd", ""] : [""];

  for (const dir of dirs) {
    for (const name of names) {
      for (const suffix of suffixes) {
        const candidate = path.join(dir, `${name}${suffix}`);
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

/**
 * Localiza um navegador Chrome ou Chromium utilizável para desenhar o logo.
 *
 * Ordem de busca: variável BRANDFY_CHROME, PATH, locais comuns do sistema
 * (Linux, macOS e Windows) e cache do Playwright.
 *
 * @param {{
 *   env?: NodeJS.ProcessEnv,
 *   platform?: NodeJS.Platform,
 *   homeDir?: string,
 * }} [options] Opções para facilitar testes.
 * @returns {string | null} Caminho absoluto do executável ou null.
 */
export function findChrome({
  env = process.env,
  platform = process.platform,
  homeDir = os.homedir(),
} = {}) {
  if (env.BRANDFY_CHROME && existsSync(env.BRANDFY_CHROME)) {
    return env.BRANDFY_CHROME;
  }

  const fromPath = findInPath(
    [
      "google-chrome",
      "google-chrome-stable",
      "chromium",
      "chromium-browser",
      "chrome",
    ],
    env,
    platform,
  );
  if (fromPath) return fromPath;

  const commonPaths =
    platform === "darwin"
      ? [
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
          "/Applications/Chromium.app/Contents/MacOS/Chromium",
          "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
        ]
      : platform === "win32"
        ? [
            "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
            "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
            env.LOCALAPPDATA
              ? path.join(
                  env.LOCALAPPDATA,
                  "Google",
                  "Chrome",
                  "Application",
                  "chrome.exe",
                )
              : "",
          ].filter(Boolean)
        : [
            "/usr/bin/google-chrome",
            "/usr/bin/google-chrome-stable",
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
            "/snap/bin/chromium",
          ];

  for (const candidate of commonPaths) {
    if (existsSync(candidate)) return candidate;
  }

  const playwrightCache =
    platform === "darwin"
      ? path.join(homeDir, "Library", "Caches", "ms-playwright")
      : platform === "win32"
        ? path.join(env.LOCALAPPDATA || homeDir, "ms-playwright")
        : path.join(homeDir, ".cache", "ms-playwright");

  return findInPlaywrightCache(playwrightCache, platform);
}

/** Folga de altura: o Chrome desconta parte da janela no modo headless novo. */
const WINDOW_SLACK = 200;

/**
 * Desenha o SVG na largura pedida. A imagem sai com uma sobra embaixo, que
 * quem chama deve recortar para a altura devolvida.
 *
 * @param {{
 *   chromePath: string,
 *   svg: string,
 *   size: { width: number, height: number },
 *   width: number,
 *   target: string,
 *   fontPath?: string,
 * }} params
 * @returns {Promise<{ width: number, height: number }>} Área útil da imagem.
 */
export async function renderSvgWithChrome({
  chromePath,
  svg,
  size,
  width,
  target,
  fontPath,
}) {
  const height = Math.max(1, Math.round((width * size.height) / size.width));
  const temporary = await mkdtemp(path.join(os.tmpdir(), "brandfy-logo-"));
  try {
    const family = svg
      .match(/font-family=["']([^"',]+)/i)?.[1]
      ?.replace(/[^\p{L}\p{N} _-]/gu, "");
    const fontFace =
      family && fontPath && existsSync(fontPath)
        ? `@font-face{font-family:"${family}";src:url("${pathToFileURL(fontPath).href}");font-weight:100 900}`
        : "";
    const body = svg.replace(/<\?xml[^>]*\?>|<!DOCTYPE[^>]*>/gi, "");
    const html = `<!doctype html><meta charset="utf-8"><style>${fontFace}html,body{margin:0;background:transparent;overflow:hidden}body>svg{display:block;width:${width}px;height:${height}px}</style>${body}`;
    const htmlPath = path.join(temporary, "logo.html");
    await writeFile(htmlPath, html, "utf8");

    const headless = /headless.?shell/i.test(path.basename(chromePath))
      ? "--headless"
      : "--headless=new";
    const result = spawnSync(
      chromePath,
      [
        headless,
        "--disable-gpu",
        "--no-sandbox",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        "--default-background-color=00000000",
        `--user-data-dir=${path.join(temporary, "perfil")}`,
        `--window-size=${width},${height + WINDOW_SLACK}`,
        `--screenshot=${target}`,
        pathToFileURL(htmlPath).href,
      ],
      { encoding: "utf8", timeout: 60_000 },
    );
    if (result.error || result.status !== 0 || !existsSync(target)) {
      const details = (result.error?.message || result.stderr || "").trim();
      throw new Error(`O navegador não conseguiu desenhar o logo: ${details}`);
    }
    return { width, height };
  } finally {
    await rm(temporary, { recursive: true, force: true, maxRetries: 5 });
  }
}
