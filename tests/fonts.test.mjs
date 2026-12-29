/**
 * Valida catálogo do Google Fonts, cópias vendored do opentype.js,
 * geração de opções tipográficas, escolha de fontes com limpeza segura,
 * wordmark em curvas com variação de peso, preservação de atributos de símbolo,
 * escala por capHeight e erros limpos na linha de comando, sem acesso à rede.
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";

import { proposeFonts } from "../skills/brandfy-tipografia-web/scripts/propose-fonts.mjs";
import { chooseFonts } from "../skills/brandfy-tipografia-web/scripts/choose-fonts.mjs";
import {
  buildWordmark,
  parseArguments as parseWordmarkArguments,
  resolveWeightVariation,
} from "../skills/brandfy-logo/scripts/build-wordmark.mjs";

const MANROPE_TTF = path.resolve("brand/fonts/manrope-variable.ttf");
const ICON_SVG = path.resolve("brand/logo/svg/icon.svg");
const CATALOG_PATH = path.resolve(
  "skills/brandfy-tipografia-web/assets/google-fonts.json",
);

/**
 * Cria uma implementação falsa de fetch para simular Google Fonts e GitHub
 * usando a fonte TTF local e bytes sintéticos de WOFF2.
 */
async function createMockFetch() {
  const ttfBytes = await readFile(MANROPE_TTF);
  const woff2Latin = Buffer.from("wOF2-mock-latin-bytes");
  const woff2LatinExt = Buffer.from("wOF2-mock-latin-ext-bytes");
  const requestedUrls = [];

  const mockFetch = async (url, init = {}) => {
    const href = String(url);
    requestedUrls.push(href);

    if (href.startsWith("https://raw.githubusercontent.com/google/fonts/main/ofl/")) {
      return new Response("SIL OPEN FONT LICENSE Version 1.1\n", { status: 200 });
    }

    if (href.startsWith("https://fonts.googleapis.com/css2?")) {
      const ua = init.headers?.["User-Agent"] ?? "";
      const weightMatch = href.match(/wght@(\d+)/);
      const weight = weightMatch ? weightMatch[1] : "400";
      if (ua.includes("Chrome")) {
        const css = [
          "/* latin-ext */",
          "@font-face {",
          "  font-family: 'Mock';",
          "  font-style: normal;",
          `  font-weight: ${weight};`,
          `  src: url(https://fonts.gstatic.com/s/mock/v1/${weight}-latin-ext.woff2) format('woff2');`,
          "  unicode-range: U+0100-02BA;",
          "}",
          "/* latin */",
          "@font-face {",
          "  font-family: 'Mock';",
          "  font-style: normal;",
          `  font-weight: ${weight};`,
          `  src: url(https://fonts.gstatic.com/s/mock/v1/${weight}-latin.woff2) format('woff2');`,
          "  unicode-range: U+0000-00FF;",
          "}",
        ].join("\n");
        return new Response(css, { status: 200 });
      }
      const ttfCss = `@font-face { font-family: 'Mock'; src: url(https://fonts.gstatic.com/s/mock/v1/${weight}.ttf) format('truetype'); }`;
      return new Response(ttfCss, { status: 200 });
    }

    if (href.endsWith(".ttf")) {
      return new Response(ttfBytes, { status: 200 });
    }
    if (href.endsWith("latin-ext.woff2")) {
      return new Response(woff2LatinExt, { status: 200 });
    }
    if (href.endsWith("latin.woff2")) {
      return new Response(woff2Latin, { status: 200 });
    }

    return new Response("Not Found", { status: 404 });
  };

  return {
    mockFetch,
    requestedUrls,
    shaLatin: createHash("sha256").update(woff2Latin).digest("hex"),
    shaLatinExt: createHash("sha256").update(woff2LatinExt).digest("hex"),
  };
}

test("catálogo google-fonts.json é válido e cobre as sete personalidades", async () => {
  const catalog = JSON.parse(await readFile(CATALOG_PATH, "utf8"));
  assert.equal(catalog.schemaVersion, 1);
  assert.ok(Array.isArray(catalog.pairs));
  assert.equal(catalog.pairs.length, 29);

  const expectedPersonalities = new Set([
    "tecnica",
    "amigavel",
    "criativa",
    "elegante",
    "editorial",
    "institucional",
    "artesanal",
  ]);
  const seenIds = new Set();
  const seenPersonalities = new Set();

  for (const pair of catalog.pairs) {
    assert.ok(pair.id && !seenIds.has(pair.id), `ID duplicado ou vazio: ${pair.id}`);
    seenIds.add(pair.id);
    assert.ok(
      expectedPersonalities.has(pair.personality),
      `Personalidade inválida: ${pair.personality}`,
    );
    seenPersonalities.add(pair.personality);
    assert.ok(pair.title?.family && Number.isInteger(pair.title.weight));
    assert.ok(
      pair.body?.family &&
        Array.isArray(pair.body.weights) &&
        pair.body.weights.length >= 2,
    );
    assert.ok(typeof pair.note === "string" && pair.note.length > 10);
    assert.ok(!pair.note.includes("—"), `Nota contém travessão: ${pair.id}`);
    assert.equal(pair.license, "SIL Open Font License 1.1");
  }

  assert.equal(seenPersonalities.size, expectedPersonalities.size);
});

test("cópias locais de opentype.js e LICENSE nas duas skills são idênticas", async () => {
  const tipografiaJs = await readFile(
    "skills/brandfy-tipografia-web/scripts/vendor/opentype.min.mjs",
  );
  const logoJs = await readFile(
    "skills/brandfy-logo/scripts/vendor/opentype.min.mjs",
  );
  assert.ok(tipografiaJs.equals(logoJs), "Cópias de opentype.min.mjs divergem.");

  const tipografiaLicense = await readFile(
    "skills/brandfy-tipografia-web/scripts/vendor/LICENSE",
    "utf8",
  );
  const logoLicense = await readFile(
    "skills/brandfy-logo/scripts/vendor/LICENSE",
    "utf8",
  );
  assert.equal(tipografiaLicense, logoLicense);
  assert.match(tipografiaLicense, /MIT License/i);
});

test("build-wordmark aplica eixo wght em fonte variável e valida faixa e fonte estática", async () => {
  await assert.rejects(
    () =>
      buildWordmark({
        name: "Brandfy",
        font: MANROPE_TTF,
      }),
    /200 a 800/,
  );

  await assert.rejects(
    () =>
      buildWordmark({
        name: "Brandfy",
        font: MANROPE_TTF,
        weight: 900,
      }),
    /fora da faixa.*200 a 800/i,
  );

  const light = await buildWordmark({
    name: "Brandfy",
    font: MANROPE_TTF,
    weight: 200,
  });
  const heavy = await buildWordmark({
    name: "Brandfy",
    font: MANROPE_TTF,
    weight: 800,
  });

  const lightWidth = Number(light.viewBox.split(" ")[2]);
  const heavyWidth = Number(heavy.viewBox.split(" ")[2]);
  assert.ok(
    heavyWidth > lightWidth + 60,
    `Peso 800 (${heavyWidth}) deveria ser bem mais largo que peso 200 (${lightWidth}).`,
  );

  const fakeStaticFont = { tables: { os2: { usWeightClass: 400 } } };
  assert.throws(
    () => resolveWeightVariation(fakeStaticFont, 700, "fonte-estatica.ttf"),
    /peso 400, diferente do --weight 700/,
  );
  assert.deepEqual(
    resolveWeightVariation(fakeStaticFont, 400, "fonte-estatica.ttf"),
    {},
  );
});

test("build-wordmark gera SVG em curvas sem <text>, com e sem símbolo", async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "brandfy-wordmark-test-"));
  try {
    const wordmarkPath = path.join(tempDir, "wordmark.svg");
    const pure = await buildWordmark({
      name: "Padaria São João",
      font: MANROPE_TTF,
      weight: 800,
      tracking: -0.02,
      color: "#00161E",
      output: wordmarkPath,
    });

    assert.match(pure.svg, /<path\b[^>]*fill="#00161E"/);
    assert.doesNotMatch(pure.svg, /<text\b/i);
    assert.match(pure.svg, /role="img"/);
    assert.match(pure.svg, /<title>Padaria São João<\/title>/);
    await access(wordmarkPath);

    const lockupPath = path.join(tempDir, "lockup.svg");
    const lockup = await buildWordmark({
      name: "Padaria São João",
      font: MANROPE_TTF,
      weight: 800,
      symbol: ICON_SVG,
      color: "#00161E",
      output: lockupPath,
    });

    assert.match(lockup.svg, /<g\b[^>]*transform="translate\(/);
    assert.match(lockup.svg, /<path fill="#00161E"/);
    assert.doesNotMatch(lockup.svg, /<text\b/i);
    assert.match(lockup.viewBox, /^0 0 \d+ \d+$/);
    await access(lockupPath);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test("build-wordmark preserva atributos de apresentação e namespaces do <svg> do símbolo", async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "brandfy-symbol-attrs-"));
  try {
    const strokeSymbol = path.join(tempDir, "stroke-icon.svg");
    await writeFile(
      strokeSymbol,
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 64 64" fill="none" stroke="#0F172A" stroke-width="4" stroke-linecap="round" style="opacity:0.9" class="marca-icone" color="#1D4ED8"><path d="M8 32h48"/></svg>',
      "utf8",
    );

    const result = await buildWordmark({
      name: "Brandfy",
      font: MANROPE_TTF,
      weight: 800,
      symbol: strokeSymbol,
      color: "#0F172A",
    });

    assert.match(result.svg, /xmlns:xlink="http:\/\/www\.w3\.org\/1999\/xlink"/);
    assert.match(result.svg, /<g\b[^>]*fill="none"/);
    assert.match(result.svg, /<g\b[^>]*stroke="#0F172A"/);
    assert.match(result.svg, /<g\b[^>]*stroke-width="4"/);
    assert.match(result.svg, /<g\b[^>]*stroke-linecap="round"/);
    assert.match(result.svg, /<g\b[^>]*style="opacity:0\.9"/);
    assert.match(result.svg, /<g\b[^>]*class="marca-icone"/);
    assert.match(result.svg, /<g\b[^>]*color="#1D4ED8"/);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test("build-wordmark mantém a mesma altura de maiúsculas entre nomes com e sem acentos/descendentes", async () => {
  const names = ["Brandfy", "Associação", "Mano"];
  const results = [];
  for (const name of names) {
    results.push(
      await buildWordmark({
        name,
        font: MANROPE_TTF,
        weight: 800,
        symbol: ICON_SVG,
        color: "#0F172A",
      }),
    );
  }

  const scales = results.map((item) => {
    const match = item.svg.match(/<path\b[^>]*scale\(([\d.]+)\)/);
    assert.ok(match, "Esperava atributo scale no path do wordmark.");
    return Number(match[1]);
  });

  assert.equal(scales[0], scales[1]);
  assert.equal(scales[1], scales[2]);
  assert.equal(results[0].capHeightPx, results[1].capHeightPx);
  assert.equal(results[1].capHeightPx, results[2].capHeightPx);
});

test("build-wordmark falha com mensagem clara quando há caractere ausente na fonte", async () => {
  await assert.rejects(
    () =>
      buildWordmark({
        name: "Marca 日本",
        font: MANROPE_TTF,
        weight: 800,
      }),
    (error) => {
      assert.match(error.message, /não contém os caracteres necessários/i);
      assert.match(error.message, /日/);
      assert.match(error.message, /本/);
      return true;
    },
  );
});

test("propose-fonts gera options.json e index.html agrupado sem enviar o nome da marca na rede", async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), "brandfy-propose-test-"));
  try {
    const { mockFetch, requestedUrls } = await createMockFetch();
    const result = await proposeFonts({
      name: "Padaria São João",
      personalities: ["tecnica"],
      output: tempDir,
      catalog: CATALOG_PATH,
      fetchImpl: mockFetch,
    });

    assert.equal(result.options.length, 4);
    assert.equal(result.skipped.length, 0);

    for (const url of requestedUrls) {
      assert.doesNotMatch(url, /Padaria|Joao|Jo%C3%A3o/i);
    }

    const json = JSON.parse(await readFile(path.join(tempDir, "options.json"), "utf8"));
    assert.equal(json.name, "Padaria São João");
    assert.equal(json.options.length, 4);
    assert.ok(json.options[0].pathData.length > 20);
    assert.ok(json.options[0].familyPathData.length > 20);

    const html = await readFile(path.join(tempDir, "index.html"), "utf8");
    assert.doesNotMatch(html, /https:\/\/fonts\.googleapis\.com/i);
    assert.doesNotMatch(html, /<script\b/i);
    assert.match(html, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
    assert.match(html, /id="grupo-tecnica"/);
    assert.doesNotMatch(html, /class="tag"/);
    assert.match(html, /class="family-specimen"/);
    assert.match(html, /<dt>Fonte de texto<\/dt>/);
    assert.match(html, /<dt>Identificador<\/dt>/);
    assert.doesNotMatch(html, /Texto:.*·.*ID/);
    assert.match(html, /<span class="nowrap">R\$&nbsp;1\.250,90<\/span>/);
    assert.match(html, /\.pair-id\s*\{[^}]*white-space:\s*nowrap/);
    assert.match(html, /data:font\/woff2;base64,/);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test("choose-fonts grava fonts.json, preserva outros papéis, exige --force e limpa sobras listadas", async () => {
  const project = await mkdtemp(path.join(os.tmpdir(), "brandfy-choose-test-"));
  try {
    const { mockFetch, shaLatin, shaLatinExt } = await createMockFetch();
    await mkdir(path.join(project, ".brandfy"), { recursive: true });
    await mkdir(path.join(project, "brand/fonts"), { recursive: true });

    const monoFile = path.join(project, "brand/fonts/jetbrains-mono-400-latin.woff2");
    const manualFile = path.join(project, "brand/fonts/manual-custom.ttf");
    await writeFile(monoFile, "mono", "utf8");
    await writeFile(manualFile, "manual", "utf8");

    await writeFile(
      path.join(project, ".brandfy/fonts.json"),
      JSON.stringify(
        {
          schemaVersion: 1,
          families: [
            {
              role: "mono",
              name: "JetBrains Mono",
              license: "SIL Open Font License 1.1",
              files: [
                {
                  file: "jetbrains-mono-400-latin.woff2",
                  url: "https://example.com/jetbrains-mono.woff2",
                  license: "SIL Open Font License 1.1",
                },
              ],
            },
          ],
        },
        null,
        2,
      ),
      "utf8",
    );

    const first = await chooseFonts({
      pair: "manrope",
      project,
      catalog: CATALOG_PATH,
      fetchImpl: mockFetch,
    });

    const manifest = JSON.parse(await readFile(first.manifestPath, "utf8"));
    assert.equal(manifest.selectedPair, "manrope");
    assert.equal(manifest.families.length, 3);

    const heading = manifest.families.find((f) => f.role === "heading");
    const body = manifest.families.find((f) => f.role === "body");
    const mono = manifest.families.find((f) => f.role === "mono");
    assert.equal(heading.name, "Manrope");
    assert.equal(body.name, "Inter");
    assert.equal(mono.name, "JetBrains Mono");

    const latinFile = heading.files.find((f) => f.subset === "latin");
    const latinExtFile = heading.files.find((f) => f.subset === "latin-ext");
    assert.equal(latinFile.sha256, shaLatin);
    assert.equal(latinExtFile.sha256, shaLatinExt);

    const oldManropeWoff = path.join(project, "brand/fonts/manrope-800-latin.woff2");
    const oldInterWoff = path.join(project, "brand/fonts/inter-400-latin.woff2");
    await writeFile(oldManropeWoff, "old-manrope", "utf8");
    await writeFile(oldInterWoff, "old-inter", "utf8");

    await assert.rejects(
      () =>
        chooseFonts({
          pair: "space-grotesk",
          project,
          catalog: CATALOG_PATH,
          fetchImpl: mockFetch,
        }),
      /Use --force/,
    );

    const forced = await chooseFonts({
      pair: "space-grotesk",
      project,
      force: true,
      catalog: CATALOG_PATH,
      fetchImpl: mockFetch,
    });

    const removedNames = forced.removedFiles.map((file) => path.basename(file)).sort();
    assert.deepEqual(removedNames, [
      "inter-400-latin.woff2",
      "inter-OFL.txt",
      "manrope-800-latin.woff2",
      "manrope-OFL.txt",
    ]);

    await assert.rejects(() => access(oldManropeWoff));
    await assert.rejects(() => access(oldInterWoff));
    await assert.rejects(() => access(path.join(project, "brand/fonts/manrope-OFL.txt")));
    await assert.rejects(() => access(path.join(project, "brand/fonts/inter-OFL.txt")));
    await access(monoFile);
    await access(manualFile);
    await access(path.join(project, "brand/fonts/space-grotesk-OFL.txt"));
    await access(path.join(project, "brand/fonts/ibm-plex-sans-OFL.txt"));
  } finally {
    await rm(project, { recursive: true, force: true });
  }
});

test("os três scripts novos exibem apenas mensagem em pt-BR no stderr sem pilha de código", () => {
  const cases = [
    ["skills/brandfy-tipografia-web/scripts/propose-fonts.mjs", []],
    ["skills/brandfy-tipografia-web/scripts/choose-fonts.mjs", []],
    [
      "skills/brandfy-logo/scripts/build-wordmark.mjs",
      ["--name", "Brandfy", "--font", MANROPE_TTF, "--output", "out.svg"],
    ],
  ];

  for (const [script, args] of cases) {
    const result = spawnSync(process.execPath, [path.resolve(script), ...args], {
      cwd: process.cwd(),
      encoding: "utf8",
    });
    assert.equal(result.status, 1, `Esperava código 1 para ${script}`);
    assert.match(result.stderr, /^Erro:\s+/);
    assert.doesNotMatch(result.stderr, /\bat\s+.*\(.+:\d+:\d+\)/);
    assert.doesNotMatch(result.stderr, /file:\/\/\//);
  }
});

test("export-logo avisa no terminal quando um SVG contém <text>", async () => {
  const project = await mkdtemp(path.join(os.tmpdir(), "brandfy-export-warn-"));
  try {
    const input = path.join(project, "brand/logo/svg");
    await mkdir(input, { recursive: true });
    await writeFile(
      path.join(input, "logo-light.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100"><text x="10" y="60" font-size="40">Marca</text></svg>',
      "utf8",
    );
    const result = spawnSync(
      process.execPath,
      [
        path.resolve("skills/brandfy-ativos-logo/scripts/export-logo.mjs"),
        "--input",
        input,
        "--output",
        path.join(project, "brand/logo/png"),
        "--manifest",
        path.join(project, "brand/manifest.json"),
        "--font",
        MANROPE_TTF,
      ],
      { cwd: process.cwd(), encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /<text>/);
    assert.match(result.stderr, /build-wordmark\.mjs/);
  } finally {
    await rm(project, { recursive: true, force: true });
  }
});

test("rede tenta de novo, respeita o limite de tempo e preserva a ordem", async () => {
  const base = path.resolve(import.meta.dirname, "../skills");
  const source = path.join(base, "brandfy-tipografia-web/scripts/network.mjs");
  const copy = path.join(base, "brandfy-logo/scripts/network.mjs");
  assert.equal(await readFile(source, "utf8"), await readFile(copy, "utf8"));
  const { fetchWithRetry, mapLimit } = await import(pathToFileURL(source).href);

  let calls = 0;
  const flaky = async () => {
    calls += 1;
    return calls === 1 ? new Response("", { status: 503 }) : new Response("ok");
  };
  const response = await fetchWithRetry("https://exemplo.test/a", {}, { fetchImpl: flaky });
  assert.equal(await response.text(), "ok");
  assert.equal(calls, 2);

  // O temporizador do AbortSignal não segura o processo, por isso o intervalo.
  const alive = setInterval(() => {}, 1000);
  const stuck = (_url, { signal }) =>
    new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason));
    });
  try {
    await assert.rejects(
      fetchWithRetry("https://exemplo.test/b", {}, { fetchImpl: stuck, timeoutMs: 20, attempts: 2 }),
      /Sem resposta de exemplo\.test após 2 tentativas/,
    );
  } finally {
    clearInterval(alive);
  }

  let active = 0;
  let peak = 0;
  const result = await mapLimit([3, 1, 2, 4], async (value) => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, value * 3));
    active -= 1;
    return value * 10;
  }, 2);
  assert.deepEqual(result, [30, 10, 20, 40]);
  assert.equal(peak, 2);
});

test("tracking em pixels é recusado com o valor que deve ser usado", () => {
  const base = ["--name", "Marca", "--font", MANROPE_TTF, "--output", "x.svg"];
  assert.throws(
    () => parseWordmarkArguments([...base, "--tracking", "-5"]),
    /proporcional ao tamanho da letra/,
  );
  assert.equal(parseWordmarkArguments([...base, "--tracking", "-0.03"]).tracking, -0.03);
});
