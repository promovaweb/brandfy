/**
 * Testes unitários do gerador de guia da marca (web, PDF e BRAND.md), sem
 * acesso à rede e sem depender de navegador instalado.
 */

import assert from "node:assert/strict";
import {
  access,
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  buildContrastPairs,
  contrastRatio,
  deriveTheme,
  formatRatio,
  pickReadableColor,
} from "../skills/brandfy-guia-pdf/scripts/guide/color.mjs";
import {
  escapeHtml,
  prefixSvgIds,
  prepareInlineSvg,
  validateSafeSvg,
} from "../skills/brandfy-guia-pdf/scripts/guide/svg.mjs";
import { findPendingFields } from "../skills/brandfy-guia-pdf/scripts/guide/data.mjs";
import { mergeBrandMdContent } from "../skills/brandfy-guia-pdf/scripts/guide/brand-md.mjs";
import { buildGuide } from "../skills/brandfy-guia-pdf/scripts/build-guide.mjs";

const MANROPE_WOFF2 = path.resolve("brand/fonts/manrope-latin.woff2");
const INTER_WOFF2 = path.resolve("brand/fonts/inter-latin.woff2");

/**
 * Cria um projeto mínimo válido em diretório temporário para testar buildGuide.
 */
async function createFixtureProject(overrides = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), "brandfy-guide-test-"));
  await mkdir(path.join(root, ".brandfy"), { recursive: true });
  await mkdir(path.join(root, "brand/colors"), { recursive: true });
  await mkdir(path.join(root, "brand/fonts"), { recursive: true });
  await mkdir(path.join(root, "brand/logo/svg"), { recursive: true });

  await copyFile(MANROPE_WOFF2, path.join(root, "brand/fonts/manrope-latin.woff2"));
  await copyFile(INTER_WOFF2, path.join(root, "brand/fonts/inter-latin.woff2"));

  const palette = overrides.palette ?? {
    name: "Marca Teste",
    projectColor: { name: "Coral", hex: "#FC5C7A" },
    families: {
      primary: {
        100: "#CCFBF6",
        400: "#37E1D0",
        500: "#2AD5BE",
        950: "#00161E",
      },
      accent: {
        200: "#FECDD6",
        500: "#FC5C7A",
        800: "#9F1E41",
      },
      neutral: {
        50: "#F2F8F9",
        200: "#C9D6DC",
        600: "#2D4C58",
        950: "#000A0E",
      },
    },
    light: {
      background: "#FFFFFF",
      surface: "#F2F8F9",
      text: "#001117",
      textMuted: "#2D4C58",
      border: "#C9D6DC",
      accent: "#9F1E41",
      focus: "#15626A",
    },
    dark: {
      background: "#000A0E",
      surface: "#001117",
      text: "#F2F8F9",
      textMuted: "#B2C6CE",
      border: "#2D4C58",
      accent: "#FDA4B7",
      focus: "#5EEDE1",
    },
  };

  const fonts = overrides.fonts ?? {
    schemaVersion: 1,
    families: [
      {
        role: "heading",
        name: "Manrope",
        fallback: "sans-serif",
        license: "SIL Open Font License 1.1",
        files: [
          {
            file: "manrope-latin.woff2",
            format: "woff2",
            weight: "200 800",
            style: "normal",
          },
        ],
      },
      {
        role: "body",
        name: "Inter",
        fallback: "sans-serif",
        license: "SIL Open Font License 1.1",
        files: [
          {
            file: "inter-latin.woff2",
            format: "woff2",
            weight: "400",
            style: "normal",
          },
        ],
      },
    ],
  };

  const guide = overrides.guide ?? {
    schemaVersion: 1,
    name: "Marca Teste",
    summary: "Identidade pronta para uso diário.",
    promise: "Simplicidade que funciona em qualquer tela.",
    mission: "Criar sistemas claros para equipes pequenas.",
    vision: "Ser referência em consistência visual.",
    values: [
      { name: "Clareza", text: "Cada regra orienta uma escolha prática." },
      { name: "Cuidado", text: "Contraste e leitura vêm em primeiro lugar." },
    ],
    logo: {
      clearSpace: "Mantenha margem livre de 15% ao redor do logo.",
      minIcon: "24 px",
      minLogo: "120 px",
    },
    colors: [
      { name: "Petróleo", token: "primary.950", use: "Fundo escuro" },
      { name: "Coral", token: "accent.500", use: "Destaque" },
      { name: "Turquesa", token: "primary.500", use: "Apoio" },
    ],
    voice: {
      avoid: ["Fale bonito sem dizer nada."],
      prefer: ["Diga o que muda na prática."],
    },
    tones: [{ situation: "Manual", tone: "Direto e prático" }],
    typography: {
      headingUse: "Títulos e aberturas.",
      bodyUse: "Parágrafos e tabelas.",
      hierarchy: [
        { label: "Título", size: 40, role: "heading", text: "Guia em uso" },
        { label: "Texto", size: 16, role: "body", text: "Leitura confortável." },
      ],
    },
  };

  await writeFile(
    path.join(root, "brand/colors/palette.json"),
    JSON.stringify(palette, null, 2),
    "utf8",
  );
  await writeFile(
    path.join(root, ".brandfy/fonts.json"),
    JSON.stringify(fonts, null, 2),
    "utf8",
  );
  await writeFile(
    path.join(root, ".brandfy/guide.json"),
    JSON.stringify(guide, null, 2),
    "utf8",
  );

  const svgLogoLight =
    overrides.logoLight ??
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 64"><defs><linearGradient id="g1"><stop offset="0%" stop-color="#00161E"/><stop offset="100%" stop-color="#FC5C7A"/></linearGradient></defs><rect width="240" height="64" fill="url(#g1)"/></svg>';
  const svgLogoDark =
    overrides.logoDark ??
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 64"><rect width="240" height="64" fill="#F2F8F9"/></svg>';

  await writeFile(path.join(root, "brand/logo/svg/logo-light.svg"), svgLogoLight, "utf8");
  await writeFile(path.join(root, "brand/logo/svg/logo-dark.svg"), svgLogoDark, "utf8");

  if (!overrides.withoutSymbol) {
    const svgIcon =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#00161E"/><circle cx="32" cy="32" r="16" fill="#FC5C7A"/></svg>';
    await writeFile(path.join(root, "brand/logo/svg/icon.svg"), svgIcon, "utf8");
    await writeFile(path.join(root, "brand/logo/svg/icon-light.svg"), svgIcon, "utf8");
    await writeFile(path.join(root, "brand/logo/svg/icon-dark.svg"), svgIcon, "utf8");
  }

  if (overrides.brandMd !== undefined) {
    await writeFile(path.join(root, "BRAND.md"), overrides.brandMd, "utf8");
  }

  return root;
}

test("contraste WCAG e escolha adaptativa de fundos funcionam para marca clara, escura, monocromática e amarela", () => {
  assert.ok(Math.abs(contrastRatio("#000000", "#FFFFFF") - 21) < 0.01);
  assert.equal(formatRatio(19.24), "19,2 para 1");
  assert.equal(pickReadableColor("#FFF8CC", ["#FFFFFF", "#2B1810"], 4.5), "#2B1810");

  const palettes = {
    clara: {
      families: {
        primary: { 100: "#F7F4EC", 300: "#E8DEC8", 500: "#D5C4A1" },
        neutral: { 50: "#FAF8F5", 900: "#1F1B16" },
      },
      light: { background: "#FFFFFF", surface: "#FAF8F5", text: "#1F1B16", textMuted: "#574E42" },
    },
    escura: {
      families: {
        primary: { 700: "#1E293B", 900: "#0F172A", 950: "#020617" },
        accent: { 500: "#38BDF8" },
        neutral: { 50: "#F8FAFC", 950: "#020617" },
      },
    },
    monocromatica: {
      families: {
        primary: { 100: "#E5E7EB", 500: "#4B5563", 900: "#111827" },
      },
    },
    amarela: {
      projectColor: { name: "Amarelo manteiga", hex: "#FDE68A" },
      families: {
        primary: { 200: "#FDE68A", 500: "#FACC15", 900: "#5C1223" },
        accent: { 200: "#FEF08A", 500: "#FDE047", 800: "#6E1426" },
        neutral: { 50: "#FFFDF5", 950: "#240B10" },
      },
      light: { background: "#FFFDF7", surface: "#FEF9E7", text: "#240B10", textMuted: "#5C2A34" },
      dark: { background: "#3B0A16", surface: "#4E0E1D", text: "#FFFDF5", textMuted: "#FDE68A" },
    },
  };

  for (const [label, palette] of Object.entries(palettes)) {
    const theme = deriveTheme(palette);
    assert.ok(
      contrastRatio(theme.paper, theme.ink) >= 4.5,
      `${label}: texto no papel abaixo de 4,5:1`,
    );
    assert.ok(
      contrastRatio(theme.soft, theme.inkMuted) >= 4.5,
      `${label}: texto secundário na superfície abaixo de 4,5:1`,
    );
    assert.ok(
      contrastRatio(theme.darkSurface, theme.lightText) >= 4.5,
      `${label}: texto no fundo escuro abaixo de 4,5:1`,
    );
    assert.ok(
      contrastRatio(theme.darkSurface, theme.lightMuted) >= 4.5,
      `${label}: texto secundário no escuro abaixo de 4,5:1`,
    );
    assert.ok(
      contrastRatio(theme.accentSurface, theme.onAccent) >= 4.5,
      `${label}: texto no destaque abaixo de 4,5:1`,
    );
    assert.ok(
      contrastRatio(theme.secondarySurface, theme.onSecondary) >= 4.5,
      `${label}: texto na secundária abaixo de 4,5:1`,
    );
    assert.ok(
      contrastRatio(theme.soft, theme.clearSpaceHatch) >= 3,
      `${label}: trama de espaço livre abaixo de 3:1`,
    );

    const pairs = buildContrastPairs(palette, theme);
    assert.ok(pairs.length >= 2, `${label}: poucos pares de contraste`);
    for (const pair of pairs) {
      assert.ok(pair.ratio >= 4.5, `${label}: par "${pair.label}" abaixo de 4,5:1`);
    }
  }
});

test("SVG recebe prefixo de id sem colisão entre cópias e recusa conteúdo perigoso", () => {
  const sample =
    '<svg viewBox="0 0 64 64" aria-labelledby="t1"><defs><linearGradient id="grad"><stop offset="0%" stop-color="#000"/></linearGradient><clipPath id="clip"><rect width="64" height="64"/></clipPath></defs><g clip-path="url(#clip)"><rect fill="url(#grad)" width="64" height="64"/><use xlink:href="#grad"/></g></svg>';

  const copyA = prefixSvgIds(sample, "uso_a_");
  const copyB = prefixSvgIds(sample, "uso_b_");

  assert.match(copyA, /id="uso_a_grad"/);
  assert.match(copyA, /url\(#uso_a_grad\)/);
  assert.match(copyA, /url\(#uso_a_clip\)/);
  assert.match(copyA, /xlink:href="#uso_a_grad"/);
  assert.doesNotMatch(copyA, /id="grad"/);
  assert.notEqual(copyA, copyB);

  const inlined = prepareInlineSvg(sample, {
    prefix: "p1_",
    ariaLabel: 'Logo "A" & <B>',
  });
  assert.match(inlined, /aria-label="Logo &quot;A&quot; &amp; &lt;B&gt;"/);
  assert.match(inlined, /id="p1_grad"/);

  const dangerousCases = [
    '<svg viewBox="0 0 10 10"><script>alert(1)</script></svg>',
    '<svg viewBox="0 0 10 10" onload="alert(1)"><rect width="10" height="10"/></svg>',
    '<svg viewBox="0 0 10 10"><foreignObject width="10" height="10"><div>x</div></foreignObject></svg>',
    '<svg viewBox="0 0 10 10"><image href="https://evil.example/a.png"/></svg>',
    '<svg viewBox="0 0 10 10"><rect style="fill:url(https://evil.example/x.svg#a)"/></svg>',
    '<svg viewBox="0 0 10 10"><a xlink:href="javascript:alert(1)"><rect width="10" height="10"/></a></svg>',
  ];

  for (const bad of dangerousCases) {
    assert.throws(() => validateSafeSvg(bad, "teste.svg"));
  }
});

test("escapeHtml neutraliza marcações e buildGuide escapa textos vindos dos dados", async () => {
  assert.equal(escapeHtml('<script>"a" & \'b\'</script>'), "&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;");

  const root = await createFixtureProject({
    guide: {
      schemaVersion: 1,
      name: 'Café <Bom> & "Forte"',
      summary: 'Resumo com <img src=x onerror=alert(1)>',
      promise: 'Promessa & <tag>',
    },
  });

  try {
    const result = await buildGuide({ project: root, noPdf: true });
    assert.equal(result.exitCode, 0);
    const html = await readFile(result.webPath, "utf8");
    assert.match(html, /Café &lt;Bom&gt; &amp; &quot;Forte&quot;/);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(html, /<img src=x onerror/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("pendências impedem a geração final e --draft gera com selo Rascunho em cada página", async () => {
  const pendingGuide = {
    schemaVersion: 1,
    name: "Marca Real",
    summary: "Pendente",
    promise: "TODO escrever promessa",
    mission: "A definir",
    vision: "",
    values: [{ name: "Valor", text: "Lorem ipsum dolor sit amet" }],
  };

  const issues = findPendingFields(pendingGuide);
  assert.ok(issues.length >= 5);
  assert.ok(issues.some((i) => i.field === "summary"));
  assert.ok(issues.some((i) => i.field === "promise"));
  assert.ok(issues.some((i) => i.field === "mission"));
  assert.ok(issues.some((i) => i.field === "vision"));
  assert.ok(issues.some((i) => i.field === "values[0].text"));

  const root = await createFixtureProject({ guide: pendingGuide });
  try {
    await assert.rejects(
      () => buildGuide({ project: root, noPdf: true }),
      (error) => {
        assert.match(error.message, /summary.*\.brandfy\/guide\.json/);
        assert.match(error.message, /promise.*\.brandfy\/guide\.json/);
        return true;
      },
    );

    const draftResult = await buildGuide({
      project: root,
      draft: true,
      noPdf: true,
    });
    assert.equal(draftResult.exitCode, 0);
    const html = await readFile(draftResult.webPath, "utf8");
    const sectionCount = (html.match(/<section\b/g) ?? []).length;
    const badgeCount = (html.match(/class="selo-rascunho">Rascunho</g) ?? []).length;
    assert.ok(sectionCount > 0);
    assert.equal(badgeCount, sectionCount);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("BRAND.md atualiza blocos marcados preservando texto da pessoa e avisa quando faltam marcadores", async () => {
  const withMarkers = [
    "# Marca Autoral",
    "",
    "Texto escrito pela pessoa que nunca pode sumir.",
    "",
    "<!-- brandfy:guide:cores:start -->",
    "antigo",
    "<!-- brandfy:guide:cores:end -->",
    "",
    "<!-- brandfy:guide:fontes:start -->",
    "antigo",
    "<!-- brandfy:guide:fontes:end -->",
    "",
    "<!-- brandfy:guide:logos:start -->",
    "antigo",
    "<!-- brandfy:guide:logos:end -->",
    "",
    "<!-- brandfy:guide:arquivos:start -->",
    "antigo",
    "<!-- brandfy:guide:arquivos:end -->",
    "",
    "Notas finais da equipe.",
  ].join("\n");

  const merged = mergeBrandMdContent(withMarkers, {
    cores: "NOVO_CORES",
    fontes: "NOVO_FONTES",
    logos: "NOVO_LOGOS",
    arquivos: "NOVO_ARQUIVOS",
  });
  assert.equal(merged.appendedBlocks.length, 0);
  assert.equal(merged.updatedBlocks.length, 4);
  assert.match(merged.content, /Texto escrito pela pessoa que nunca pode sumir\./);
  assert.match(merged.content, /Notas finais da equipe\./);
  assert.match(merged.content, /NOVO_CORES/);
  assert.doesNotMatch(merged.content, /antigo/);

  const root = await createFixtureProject({
    brandMd: "# Meu Manual\n\nParágrafo próprio da equipe.\n",
  });
  try {
    const result = await buildGuide({ project: root, noPdf: true });
    assert.ok(result.brandMd.warning, "Esperava aviso quando faltam marcadores");
    const updatedMd = await readFile(path.join(root, "BRAND.md"), "utf8");
    assert.match(updatedMd, /Parágrafo próprio da equipe\./);
    assert.match(updatedMd, /<!-- brandfy:guide:cores:start -->/);
    assert.match(updatedMd, /<!-- brandfy:guide:fontes:start -->/);
    assert.match(updatedMd, /<!-- brandfy:guide:logos:start -->/);
    assert.match(updatedMd, /<!-- brandfy:guide:arquivos:start -->/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("assunto sem dado não gera página e marca sem símbolo gera guia completo ajustado", async () => {
  const root = await createFixtureProject({
    withoutSymbol: true,
    guide: {
      schemaVersion: 1,
      name: "Só Nome",
      summary: "Marca tipográfica pura.",
      logo: {
        clearSpace: "Mantenha 20% da altura do nome livres em todos os lados.",
        minLogo: "110 px",
      },
      colors: [{ name: "Petróleo", token: "primary.950", use: "Cor única" }],
    },
  });

  try {
    const result = await buildGuide({ project: root, noPdf: true });
    assert.equal(result.exitCode, 0);
    assert.ok(result.sections.includes("capa"));
    assert.ok(result.sections.includes("logo"));
    assert.ok(result.sections.includes("espaco"));
    assert.ok(result.sections.includes("tamanho"));
    assert.ok(result.sections.includes("erros"));
    assert.ok(result.sections.includes("cores"));
    assert.ok(result.sections.includes("arquivos"));

    // Seções sem dados ou que dependem de símbolo foram omitidas
    assert.ok(!result.sections.includes("essencia"));
    assert.ok(!result.sections.includes("missao"));
    assert.ok(!result.sections.includes("valores"));
    assert.ok(!result.sections.includes("versoes"));
    assert.ok(!result.sections.includes("hierarquia"));
    assert.ok(!result.sections.includes("voz"));
    assert.ok(!result.sections.includes("tons"));

    const html = await readFile(result.webPath, "utf8");
    assert.match(html, /class="escuro capa sem-simbolo"/);
    assert.match(html, /class="livre livre-wordmark"/);
    assert.doesNotMatch(html, /icone\.svg/);
    await access(path.join(root, "brand/guide/arquivos/logo-claro.svg"));
    await access(path.join(root, "brand/guide/arquivos/cores.json"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("sem navegador disponível gera web e retorna código 2; erro na CLI não mostra pilha", async () => {
  const root = await createFixtureProject();
  try {
    const noBrowser = await buildGuide({
      project: root,
      findChromeImpl: () => null,
    });
    assert.equal(noBrowser.exitCode, 2);
    assert.match(noBrowser.warning, /Chrome|Chromium/i);
    await access(noBrowser.webPath);

    const cliFail = spawnSync(
      process.execPath,
      [
        path.resolve("skills/brandfy-guia-pdf/scripts/build-guide.mjs"),
        "--argumento-invalido",
      ],
      { cwd: process.cwd(), encoding: "utf8" },
    );
    assert.equal(cliFail.status, 1);
    assert.match(cliFail.stderr, /^Erro:\s+/);
    assert.doesNotMatch(cliFail.stderr, /\bat\s+.*\(.+:\d+:\d+\)/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
