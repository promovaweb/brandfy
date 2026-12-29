/**
 * Testes unitários das peças de exemplo por canal, do exportador de PNGs e do
 * preenchimento de modelos SVG, sem acesso à rede e sem navegador.
 */

import assert from "node:assert/strict";
import {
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

import { buildGuide } from "../skills/brandfy-guia-pdf/scripts/build-guide.mjs";
import {
  exportPieces,
  filterPieces,
  parseArguments,
} from "../skills/brandfy-guia-pdf/scripts/export-pieces.mjs";
import { contrastRatio, deriveTheme } from "../skills/brandfy-guia-pdf/scripts/guide/color.mjs";
import { loadBrandData } from "../skills/brandfy-guia-pdf/scripts/guide/data.mjs";
import {
  buildExportablePieces,
  buildPieceSections,
} from "../skills/brandfy-guia-pdf/scripts/guide/pieces.mjs";
import {
  derivePieceCopy,
  pickCompletePhrase,
  renderLogoForSlot,
  titleSizeCqw,
} from "../skills/brandfy-guia-pdf/scripts/guide/pieces/helpers.mjs";
import { escapeHtml, prepareInlineSvg } from "../skills/brandfy-guia-pdf/scripts/guide/svg.mjs";
import { installTemplates } from "../skills/brandfy-templates-canais/scripts/install-templates.mjs";

const MANROPE_WOFF2 = path.resolve("brand/fonts/manrope-latin.woff2");
const INTER_WOFF2 = path.resolve("brand/fonts/inter-latin.woff2");

/**
 * Cria um projeto temporário completo para testar peças, exportação e SVGs.
 */
async function createProjectFixture(overrides = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), "brandfy-pieces-test-"));
  await mkdir(path.join(root, ".brandfy"), { recursive: true });
  await mkdir(path.join(root, "brand/colors"), { recursive: true });
  await mkdir(path.join(root, "brand/fonts"), { recursive: true });
  await mkdir(path.join(root, "brand/logo/svg"), { recursive: true });

  await copyFile(MANROPE_WOFF2, path.join(root, "brand/fonts/manrope-latin.woff2"));
  await copyFile(INTER_WOFF2, path.join(root, "brand/fonts/inter-latin.woff2"));

  const palette = overrides.palette ?? {
    name: "Oficina Clara",
    projectColor: { name: "Coral", hex: "#FC5C7A" },
    families: {
      primary: {
        100: "#CCFBF6",
        400: "#37E1D0",
        500: "#2AD5BE",
        800: "#115E63",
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
    name: "Oficina Clara",
    summary: "Identidade direta para equipes pequenas.",
    promise: "Comunicação limpa do papel à tela.",
    mission: "Organizar marcas sem ruído visual.",
    vision: "Ser referência em clareza cotidiana.",
    values: [
      { name: "Clareza", text: "Cada escolha tem motivo simples." },
      { name: "Consistência", text: "Todas as peças falam a mesma língua." },
    ],
    logo: {
      clearSpace: "Mantenha 15% de margem livre ao redor do símbolo.",
      minIcon: "24 px",
      minLogo: "120 px",
    },
    colors: [
      { name: "Petróleo", token: "primary.950", use: "Fundo escuro" },
      { name: "Coral", token: "accent.500", use: "Destaque" },
      { name: "Turquesa", token: "primary.400", use: "Apoio" },
    ],
    voice: {
      avoid: ["Fale difícil sem necessidade."],
      prefer: ["Use frases curtas e concretas.", "Confira contraste antes de publicar."],
    },
    tones: [{ situation: "Manual", tone: "Direto e objetivo" }],
    typography: {
      headingUse: "Títulos e chamadas.",
      bodyUse: "Textos e legendas.",
      hierarchy: [
        { label: "Abertura", size: 56, role: "heading", text: "Marca em ordem" },
        { label: "Título", size: 40, role: "heading", text: "Guia pronto para uso" },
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

  // SVGs com marcas identificáveis para testar seleção de variante por fundo
  const logoLight =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 64" data-variant="logo-light"><rect width="240" height="64" fill="#00161E"/></svg>';
  const logoDark =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 64" data-variant="logo-dark"><rect width="240" height="64" fill="#F2F8F9"/></svg>';

  await writeFile(path.join(root, "brand/logo/svg/logo-light.svg"), logoLight, "utf8");
  await writeFile(path.join(root, "brand/logo/svg/logo-dark.svg"), logoDark, "utf8");

  if (!overrides.withoutSymbol) {
    const iconBadge =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" data-variant="icon-badge"><rect width="64" height="64" rx="14" fill="#00161E"/><circle cx="32" cy="32" r="14" fill="#FC5C7A"/></svg>';
    const iconLight =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" data-variant="icon-light"><circle cx="32" cy="32" r="24" fill="#00161E"/></svg>';
    const iconDark =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" data-variant="icon-dark"><circle cx="32" cy="32" r="24" fill="#F2F8F9"/></svg>';
    await writeFile(path.join(root, "brand/logo/svg/icon.svg"), iconBadge, "utf8");
    await writeFile(path.join(root, "brand/logo/svg/icon-light.svg"), iconLight, "utf8");
    await writeFile(path.join(root, "brand/logo/svg/icon-dark.svg"), iconDark, "utf8");
  }

  return root;
}

test("seções de peças saem na ordem exata entre Tom por situação e Arquivos com as quantidades corretas", async () => {
  const root = await createProjectFixture();
  try {
    const result = await buildGuide({ project: root, noPdf: true });
    assert.equal(result.exitCode, 0);

    const tonsIndex = result.sections.indexOf("tons");
    const arquivosIndex = result.sections.indexOf("arquivos");
    assert.ok(tonsIndex >= 0 && arquivosIndex > tonsIndex);

    const pieceSectionIds = result.sections.slice(tonsIndex + 1, arquivosIndex);
    assert.deepEqual(pieceSectionIds, [
      "pecas",
      "carrossel",
      "stories",
      "videos",
      "apresentacao",
      "email",
      "papelaria",
      "papel",
      "site",
      "icones",
    ]);

    const data = await loadBrandData(root);
    const theme = deriveTheme(data.palette);
    let n = 0;
    const inlineSvg = (asset, tag) =>
      prepareInlineSvg(asset.content, { prefix: `t_${tag}_${++n}_` });
    const pieces = buildExportablePieces({ data, theme, inlineSvg, escapeHtml });

    const byChannel = (ch) => pieces.filter((p) => p.channel === ch);
    assert.equal(byChannel("posts").length, 4);
    assert.equal(byChannel("carrossel").length, 5);
    assert.equal(byChannel("stories").length, 4);
    assert.equal(byChannel("videos").length, 2);
    assert.equal(byChannel("apresentacao").length, 3);
    assert.equal(byChannel("email").length, 2);
    assert.equal(byChannel("cartao").length, 2);
    assert.equal(byChannel("papelaria").length, 2);
    assert.equal(byChannel("site").length, 2);
    assert.equal(byChannel("avatar").length, 1);

    // Dimensões exatas por canal
    assert.deepEqual(
      byChannel("posts").map((p) => [p.width, p.height]),
      [
        [1080, 1350],
        [1080, 1350],
        [1080, 1350],
        [1080, 1350],
      ],
    );
    assert.deepEqual([byChannel("stories")[0].width, byChannel("stories")[0].height], [1080, 1920]);
    assert.deepEqual([byChannel("videos")[0].width, byChannel("videos")[0].height], [1280, 720]);
    assert.deepEqual([byChannel("apresentacao")[0].width, byChannel("apresentacao")[0].height], [1600, 900]);
    assert.deepEqual([byChannel("email")[0].width, byChannel("email")[0].height], [1200, 520]);
    assert.deepEqual([byChannel("cartao")[0].width, byChannel("cartao")[0].height], [1050, 600]);
    assert.deepEqual([byChannel("papelaria")[0].width, byChannel("papelaria")[0].height], [1240, 1754]);
    assert.deepEqual([byChannel("papelaria")[1].width, byChannel("papelaria")[1].height], [1100, 550]);
    assert.deepEqual([byChannel("avatar")[0].width, byChannel("avatar")[0].height], [1080, 1080]);

    // Página web inclui <dialog> nativo para ampliar peças
    const html = await readFile(result.webPath, "utf8");
    assert.match(html, /<dialog id="visor-peca"/);
    assert.match(html, /class="peca-gatilho"/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("textos derivados sem guide.pieces usam apenas dados da marca e nunca inventam números, preços ou promoções", async () => {
  const root = await createProjectFixture();
  try {
    const data = await loadBrandData(root);
    const copy = derivePieceCopy(data);

    assert.equal(copy.contactName, "Seu nome");
    assert.equal(copy.contactRole, "Seu cargo");
    assert.equal(copy.contactEmail, "seuemail@suaempresa.com");
    assert.equal(copy.site, "suaempresa.com");

    const allStrings = [
      copy.headline,
      copy.bigStatement,
      copy.shortStatement,
      copy.bodyLead,
      copy.question,
      ...copy.options,
      ...copy.steps,
      copy.cta,
      copy.videoTitleMain,
      copy.videoTitleShort,
      copy.slideOpening,
      copy.slideTurn,
    ].join(" ");

    assert.doesNotMatch(allStrings, /R\$|\b\d+%\b|promoção|desconto|grátis|depoimento|dias úteis/i);

    // Degraus tipográficos reduzem fonte quando o nome de 40 letras ou título de 60 letras passa da área livre
    const box = { maxWidthCqw: 83, maxHeightCqw: 36, minCqw: 5.0 };
    const shortSize = parseFloat(titleSizeCqw("Marca simples", 11, box));
    const longNameSize = parseFloat(titleSizeCqw("Confeitaria Nossa Senhora das Graças Ltda", 11, box));
    const longTitleSize = parseFloat(
      titleSizeCqw("Uma chamada longa de sessenta caracteres para testar o corte", 11, box),
    );
    assert.ok(longNameSize < shortSize, "Nome de 40 letras deveria reduzir o tamanho em cqw");
    assert.ok(longTitleSize < longNameSize, "Título de 60 letras deveria reduzir ainda mais em cqw");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("versão do logo obedece ao fundo (claro, escuro e placa no colorido) e garante contraste >= 4,5:1", async () => {
  const root = await createProjectFixture();
  try {
    const data = await loadBrandData(root);
    const theme = deriveTheme(data.palette);
    let n = 0;
    const inlineSvg = (asset, tag) =>
      prepareInlineSvg(asset.content, { prefix: `v_${tag}_${++n}_` });
    const pieces = buildExportablePieces({ data, theme, inlineSvg, escapeHtml });

    for (const piece of pieces) {
      assert.ok(
        contrastRatio(piece.bg, piece.fg) >= 4.5,
        `Contraste insuficiente na peça ${piece.id}: ${piece.bg} vs ${piece.fg}`,
      );
    }

    const postDestaque = pieces.find((p) => p.id === "post-simbolo-destaque");
    assert.match(postDestaque.innerHtml, /data-variant="icon-badge"/);

    const postFrase = pieces.find((p) => p.id === "post-frase-grande");
    assert.match(postFrase.innerHtml, /data-variant="logo-dark"/);

    const postFaixas = pieces.find((p) => p.id === "post-faixas-de-cor");
    assert.match(postFaixas.innerHtml, /data-variant="logo-light"/);

    const carClaro = pieces.find((p) => p.id === "carrossel-02-fundo-claro");
    assert.match(carClaro.innerHtml, /data-variant="icon-light"/);

    const carEscuro = pieces.find((p) => p.id === "carrossel-03-fundo-escuro");
    assert.match(carEscuro.innerHtml, /data-variant="icon-dark"/);

    const carColorido = pieces.find((p) => p.id === "carrossel-04-fundo-colorido");
    assert.match(carColorido.innerHtml, /data-variant="icon-badge"/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("marca sem símbolo e de uma cor só gera peças válidas com monograma ou logo com nome", async () => {
  const root = await createProjectFixture({
    withoutSymbol: true,
    palette: {
      name: "Estúdio Mono",
      projectColor: { name: "Azul ardósia", hex: "#1E3A5F" },
      families: {
        primary: {
          100: "#DCE6F2",
          500: "#1E3A5F",
          950: "#0B1626",
        },
        neutral: {
          50: "#F6F8FA",
          200: "#CBD5E1",
          950: "#0B1626",
        },
      },
      light: {
        background: "#FFFFFF",
        surface: "#F6F8FA",
        text: "#0B1626",
        textMuted: "#334155",
        border: "#CBD5E1",
        accent: "#1E3A5F",
        focus: "#1E3A5F",
      },
      dark: {
        background: "#0B1626",
        surface: "#12233B",
        text: "#F6F8FA",
        textMuted: "#CBD5E1",
        border: "#334155",
        accent: "#DCE6F2",
        focus: "#DCE6F2",
      },
    },
    guide: {
      schemaVersion: 1,
      name: "Estúdio Mono",
      summary: "Marca de uma cor só, sem símbolo.",
      colors: [{ name: "Azul ardósia", token: "primary.500", use: "Cor única" }],
    },
  });

  try {
    const data = await loadBrandData(root);
    const theme = deriveTheme(data.palette);
    let n = 0;
    const inlineSvg = (asset, tag) =>
      prepareInlineSvg(asset.content, { prefix: `m_${tag}_${++n}_` });
    const sections = buildPieceSections({ data, theme, inlineSvg, escapeHtml });
    const pieces = buildExportablePieces({ data, theme, inlineSvg, escapeHtml });

    assert.equal(sections.length, 10);
    const postDestaque = pieces.find((p) => p.id === "post-simbolo-destaque");
    assert.match(postDestaque.innerHtml, /class="peca-mono"/);
    assert.match(postDestaque.innerHtml, />E</);

    const iconSection = sections.find((s) => s.id === "icones");
    assert.match(iconSection.html, /class="peca-mono peca-mono-redondo"/);

    // Contraste mantido em todas as peças de marca monocromática
    for (const piece of pieces) {
      assert.ok(contrastRatio(piece.bg, piece.fg) >= 4.5);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("escapeHtml protege guide.pieces contra injeção de HTML", async () => {
  const root = await createProjectFixture({
    guide: {
      schemaVersion: 1,
      name: 'Marca <Segura> & "Limpa"',
      summary: "Resumo limpo.",
      pieces: {
        headline: '<script>alert(1)</script> & Título',
        message: 'Mensagem com <img src=x onerror=alert(1)>',
        question: 'Qual <opção>?',
        options: ['Opção <1>', 'Opção "2"'],
        steps: ['Passo <A>', 'Passo & B'],
        cta: 'Abrir <agora>',
        site: 'marca.com/<x>',
      },
    },
  });

  try {
    const result = await buildGuide({ project: root, noPdf: true });
    const html = await readFile(result.webPath, "utf8");
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; Título/);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
    assert.doesNotMatch(html, /<img src=x onerror/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("export-pieces filtra canais, nomeia arquivos em português, grava pecas.json e index.html e sai com código 2 sem Chrome", async () => {
  const root = await createProjectFixture();
  try {
    const parsed = parseArguments(["--project", root, "--only", "posts,stories"]);
    assert.deepEqual(parsed.only, ["posts", "stories"]);

    assert.throws(
      () => parseArguments(["--only", "inexistente"]),
      /Canal desconhecido/,
    );

    const noChrome = await exportPieces({
      project: root,
      only: ["posts"],
      findChromeImpl: () => null,
    });
    assert.equal(noChrome.exitCode, 2);
    assert.match(noChrome.warning, /Chrome|Chromium/i);

    const renderedCalls = [];
    const ok = await exportPieces({
      project: root,
      only: ["posts", "avatar"],
      findChromeImpl: () => "/fake/chrome",
      renderPngImpl: async ({ pngPath, width, height }) => {
        renderedCalls.push({ file: path.basename(pngPath), width, height });
        await writeFile(pngPath, "PNG_FAKE", "utf8");
      },
    });

    assert.equal(ok.exitCode, 0);
    assert.deepEqual(
      renderedCalls.map((c) => c.file).sort(),
      [
        "avatar-perfil.png",
        "post-faixas-de-cor.png",
        "post-frase-grande.png",
        "post-letra-como-imagem.png",
        "post-simbolo-destaque.png",
      ],
    );

    const manifest = JSON.parse(await readFile(ok.manifestPath, "utf8"));
    assert.equal(manifest.brand, "Oficina Clara");
    assert.equal(manifest.pieces.length, 5);
    assert.equal(manifest.pieces[0].width, 1080);

    const gallery = await readFile(ok.galleryPath, "utf8");
    assert.match(gallery, /Peças da marca Oficina Clara/);
    assert.match(gallery, /@font-face/);
    assert.match(gallery, /repeat\(4,minmax\(0,1fr\)\)/);
    assert.match(gallery, /Para uma frase forte no feed/);
    assert.match(gallery, /post-frase-grande\.png/);
    assert.match(gallery, /Baixar PNG/);

    // Erro na CLI não exibe pilha
    const cliFail = spawnSync(
      process.execPath,
      [
        path.resolve("skills/brandfy-guia-pdf/scripts/export-pieces.mjs"),
        "--desconhecido",
      ],
      { cwd: process.cwd(), encoding: "utf8" },
    );
    assert.equal(cliFail.status, 1);
    assert.match(cliFail.stderr, /^Erro:\s+/);
    assert.doesNotMatch(cliFail.stderr, /\bat\s+.*\(.+:\d+:\d+\)/);

    // filterPieces devolve tudo quando only é null
    assert.equal(filterPieces([{ channel: "posts" }, { channel: "stories" }], null).length, 2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("install-templates preenche cores, fontes e nome da marca nos SVGs e preserva alterações da pessoa", async () => {
  const root = await createProjectFixture();
  try {
    const first = await installTemplates({ project: root });
    assert.equal(first.branded, true);
    assert.equal(first.copied.length, 6);
    assert.equal(first.skipped.length, 0);

    const thumbPath = path.join(root, "brand/templates/youtube-thumbnail.svg");
    const thumbSvg = await readFile(thumbPath, "utf8");
    assert.match(thumbSvg, /Oficina Clara/);
    assert.match(thumbSvg, /Manrope, sans-serif/);
    assert.match(thumbSvg, /#FC5C7A/);
    assert.doesNotMatch(thumbSvg, /#2563EB/);
    assert.doesNotMatch(thumbSvg, /Inter, sans-serif/);
    assert.doesNotMatch(thumbSvg, /\{\{|FOTO_OU_OBJETO/);

    // Simula alteração manual da pessoa e roda novamente sem --force
    const customMarker = "<!-- editado pela pessoa -->";
    await writeFile(thumbPath, `${thumbSvg}\n${customMarker}\n`, "utf8");

    const second = await installTemplates({ project: root });
    assert.equal(second.copied.length, 0);
    assert.equal(second.skipped.length, 6);

    const preserved = await readFile(thumbPath, "utf8");
    assert.match(preserved, /<!-- editado pela pessoa -->/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("ajustes: títulos mantêm ponto de partida quando cabem e só reduzem quando passam da área livre", () => {
  // Texto curto mantém o ponto de partida exato aprovado
  assert.equal(titleSizeCqw("Bolos feitos hoje", 9.6, { maxWidthCqw: 83, maxHeightCqw: 48 }), "9.60cqw");
  assert.equal(titleSizeCqw("Sua marca também precisa de sistema.", 13.9, { maxWidthCqw: 83, maxHeightCqw: 84 }), "13.90cqw");
  assert.equal(titleSizeCqw("Logo sem erro", 14.8, { maxWidthCqw: 72, maxHeightCqw: 38 }), "14.80cqw");

  // Texto longo demais reduz apenas o necessário para caber
  const reduced = parseFloat(
    titleSizeCqw(
      "Uma chamada muito longa de sessenta caracteres que exige degrau menor",
      14.8,
      { maxWidthCqw: 72, maxHeightCqw: 38, minCqw: 6.4 },
    ),
  );
  assert.ok(reduced < 14.8 && reduced >= 6.4);
});

test("ajustes: textos automáticos servem a qualquer negócio, não cortam frase no meio e adaptam carrossel e story", async () => {
  // Nunca corta uma frase no meio: pula a longa e usa a frase inteira seguinte
  const picked = pickCompletePhrase(
    [
      "Bolos e doces feitos no dia, com sabor de mesa farta e cuidado em cada detalhe.",
      "Doces de família feitos hoje.",
    ],
    46,
  );
  assert.equal(picked, "Doces de família feitos hoje.");

  // Negócio sem guide.pieces e com 3 valores
  const root3 = await createProjectFixture({
    guide: {
      schemaVersion: 1,
      name: "Padaria Central",
      summary: "Pães artesanais todos os dias.",
      promise: "Fermentação natural com farinha escolhida.",
      values: [
        { name: "Fermentação lenta", text: "Cada massa descansa no tempo certo." },
        { name: "Farinha selecionada", text: "Trabalhamos com produtores locais." },
        { name: "Forno quente", text: "Fornadas distribuídas ao longo do dia." },
      ],
      colors: [{ name: "Petróleo", token: "primary.950", use: "Base" }],
    },
  });

  // Negócio com menos de 2 valores (1 valor, sem voice.prefer)
  const root1 = await createProjectFixture({
    guide: {
      schemaVersion: 1,
      name: "Ateliê Sul",
      summary: "Cerâmica feita à mão.",
      promise: "Peças únicas pensadas para a mesa diária.",
      values: [{ name: "Feito à mão", text: "Cada peça passa pelo torno." }],
      colors: [{ name: "Petróleo", token: "primary.950", use: "Base" }],
    },
  });

  try {
    const data3 = await loadBrandData(root3);
    const copy3 = derivePieceCopy(data3);
    assert.equal(copy3.listTitle, "O que nos guia");
    assert.deepEqual(copy3.steps, ["Fermentação lenta", "Farinha selecionada", "Forno quente"]);
    assert.equal(copy3.useQuestionStory, true);
    assert.equal(copy3.question, "O que pesa mais para você?");
    assert.deepEqual(copy3.options, ["Fermentação lenta", "Farinha selecionada"]);
    assert.deepEqual(copy3.carouselPages, ["Fermentação lenta", "Farinha selecionada", "Forno quente"]);
    assert.notEqual(copy3.carouselCover, "Como usar o logo sem errar");

    const data1 = await loadBrandData(root1);
    const theme1 = deriveTheme(data1.palette);
    let n = 0;
    const inlineSvg = (asset, tag) =>
      prepareInlineSvg(asset.content, { prefix: `a_${tag}_${++n}_` });
    const pieces1 = buildExportablePieces({ data: data1, theme: theme1, inlineSvg, escapeHtml });

    // Com 1 valor e sem voice.prefer, o carrossel gera menos páginas (capa + 1 + fechamento = 3)
    const car1 = pieces1.filter((p) => p.channel === "carrossel");
    assert.equal(car1.length, 3);

    // Com menos de 2 valores, story-pergunta usa a promessa
    const stPerg = pieces1.find((p) => p.id === "story-pergunta");
    assert.equal(stPerg.title, "Promessa");
    assert.match(stPerg.innerHtml, /Peças únicas pensadas para a mesa diária\./);
  } finally {
    await rm(root3, { recursive: true, force: true });
    await rm(root1, { recursive: true, force: true });
  }
});

test("ajustes: logo longo (> 6:1) amplia até 80%, cai para símbolo abaixo de 2,4% e usa símbolo no topo web abaixo de 640px", async () => {
  const longLogoLight =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3600 300" data-variant="logo-light"><rect width="3600" height="300" fill="#00161E"/></svg>';
  const ultraLongLogoLight =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 7000 300" data-variant="logo-light"><rect width="7000" height="300" fill="#00161E"/></svg>';

  const root = await createProjectFixture();
  try {
    // 1. Proporção 12:1 -> ocupa 80% em post (nome ~3,33cqw >= 2,4cqw), mas cai para símbolo em slot estreito (36cqw -> ~1,5cqw < 2,4cqw)
    await writeFile(path.join(root, "brand/logo/svg/logo-light.svg"), longLogoLight, "utf8");
    const data = await loadBrandData(root);
    const theme = deriveTheme(data.palette);
    let n = 0;
    const inlineSvg = (asset, tag) =>
      prepareInlineSvg(asset.content, { prefix: `l_${tag}_${++n}_` });

    const wideSlot = renderLogoForSlot({
      bg: "#FFFFFF",
      data,
      theme,
      inlineSvg,
      escapeHtml,
      tag: "wide",
      slotMaxWidthCqw: 56,
    });
    assert.equal(wideSlot.isLong, true);
    assert.equal(wideSlot.fellBackToSymbol, false);
    assert.match(wideSlot.html, /data-variant="logo-light"/);

    const narrowSlot = renderLogoForSlot({
      bg: "#FFFFFF",
      data,
      theme,
      inlineSvg,
      escapeHtml,
      tag: "narrow",
      slotMaxWidthCqw: 36,
      allowExpandTo80: false,
    });
    assert.equal(narrowSlot.isLong, true);
    assert.equal(narrowSlot.fellBackToSymbol, true);
    assert.match(narrowSlot.html, /data-variant="icon-light"/);

    // Topo da página web inclui marcação para trocar por símbolo abaixo de 640px
    const built = await buildGuide({ project: root, noPdf: true });
    const html = await readFile(built.webPath, "utf8");
    assert.match(html, /class="nav-logo-longo"/);
    assert.match(html, /class="nav-logo-simb"/);

    // 2. Proporção 23,3:1 -> mesmo com 80% de largura fica abaixo de 2,4%, então usa só o símbolo
    await writeFile(path.join(root, "brand/logo/svg/logo-light.svg"), ultraLongLogoLight, "utf8");
    const dataUltra = await loadBrandData(root);
    const ultraSlot = renderLogoForSlot({
      bg: "#FFFFFF",
      data: dataUltra,
      theme,
      inlineSvg,
      escapeHtml,
      tag: "ultra",
      slotMaxWidthCqw: 56,
    });
    assert.equal(ultraSlot.fellBackToSymbol, true);
    assert.match(ultraSlot.html, /data-variant="icon-light"/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
