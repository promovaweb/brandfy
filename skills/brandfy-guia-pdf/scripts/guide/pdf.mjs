/**
 * Localização do Chrome ou Chromium instalado na máquina e geração do PDF
 * em 16:9 via linha de comando (--headless --print-to-pdf), sem dependências
 * npm externas.
 */

import { existsSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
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
 * Localiza um navegador Chrome ou Chromium utilizável para impressão em PDF.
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

/**
 * Mensagem clara exibida quando nenhum Chrome ou Chromium é encontrado.
 *
 * @returns {string}
 */
export function missingChromeMessage() {
  return [
    "Guia web gerado em brand/guide/index.html, mas nenhum Chrome ou Chromium foi encontrado para gerar o PDF.",
    "Instale o Google Chrome ou Chromium (por exemplo: sudo apt install chromium, brew install --cask google-chrome, ou npx playwright install chromium)",
    "ou informe o caminho do executável na variável BRANDFY_CHROME e rode o comando novamente.",
  ].join(" ");
}

/**
 * Gera o arquivo PDF usando Chrome/Chromium em modo headless.
 *
 * @param {{ chromePath: string, htmlPath: string, pdfPath: string }} params
 * @returns {void}
 */
export function renderPdfWithChrome({ chromePath, htmlPath, pdfPath }) {
  const fileUrl = pathToFileURL(path.resolve(htmlPath)).href;
  const isHeadlessShell = /headless.?shell/i.test(path.basename(chromePath));
  const args = [
    isHeadlessShell ? "--headless" : "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--allow-file-access-from-files",
    "--no-pdf-header-footer",
    `--print-to-pdf=${path.resolve(pdfPath)}`,
    fileUrl,
  ];

  const result = spawnSync(chromePath, args, {
    encoding: "utf8",
    timeout: 60_000,
  });

  if (result.error) {
    throw new Error(
      `Não foi possível executar o navegador (${chromePath}): ${result.error.message}`,
    );
  }
  if (result.status !== 0 || !existsSync(pdfPath)) {
    const details = (result.stderr || result.stdout || "").trim();
    throw new Error(
      `O navegador falhou ao gerar o PDF (código ${result.status ?? "desconhecido"})${details ? `: ${details}` : "."}`,
    );
  }
}
