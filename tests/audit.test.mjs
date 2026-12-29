/**
 * Testes da auditoria da marca, sem rede e sem navegador.
 *
 * Cada teste monta um projeto temporário completo, planta um problema por
 * vez e confere se a auditoria aponta o arquivo certo. A auditoria só pode
 * gravar o relatório: os demais arquivos precisam ficar iguais.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(
  new URL("../skills/brandfy-auditoria/scripts/audit-brand.mjs", import.meta.url),
);

/**
 * Monta os bytes de um PNG pequeno só com o cabeçalho que a auditoria lê.
 *
 * @param {number} width Largura declarada.
 * @param {number} height Altura declarada.
 * @returns {Buffer}
 */
function pngBytes(width, height) {
  const bytes = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12, "ascii");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

/**
 * Cria um projeto de marca completo e certo em pasta temporária.
 * O guia web e as peças são gravados por último, para ficarem mais novos
 * que os arquivos de origem.
 *
 * @returns {Promise<string>} Raiz do projeto.
 */
async function createPassingProject() {
  const root = await mkdtemp(path.join(os.tmpdir(), "brandfy-audit-test-"));
  const write = async (relative, content) => {
    const target = path.join(root, relative);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content, "utf8");
  };

  await write(".brandfy/config.yaml", "brand_directory: brand\n");

  const palette = {
    name: "Marca Certa",
    families: {
      primary: { 500: "#123456", 950: "#0A1622" },
      accent: { 500: "#FC5C7A" },
      neutral: { 50: "#F2F8F9", 950: "#0A1622" },
    },
    light: {
      background: "#FFFFFF",
      surface: "#F2F8F9",
      text: "#111111",
      textMuted: "#333333",
    },
    dark: {
      background: "#0A1622",
      surface: "#123456",
      text: "#FFFFFF",
      textMuted: "#E8EEF2",
    },
  };
  await write("brand/colors/palette.json", JSON.stringify(palette, null, 2));

  await write(
    ".brandfy/fonts.json",
    JSON.stringify(
      {
        schemaVersion: 1,
        families: [
          {
            role: "heading",
            name: "Manrope",
            fallback: "sans-serif",
            license: "SIL Open Font License 1.1",
            licenseFile: "brand/fonts/manrope-OFL.txt",
            files: [{ file: "manrope.woff2", format: "woff2", weight: "700" }],
          },
          {
            role: "body",
            name: "Inter",
            fallback: "sans-serif",
            license: "SIL Open Font License 1.1",
            licenseFile: "brand/fonts/inter-OFL.txt",
            files: [{ file: "inter.woff2", format: "woff2", weight: "400" }],
          },
        ],
      },
      null,
      2,
    ),
  );
  await write("brand/fonts/manrope.woff2", "fonte manrope");
  await write("brand/fonts/inter.woff2", "fonte inter");
  await write("brand/fonts/manrope-OFL.txt", "licença manrope");
  await write("brand/fonts/inter-OFL.txt", "licença inter");

  await write(
    ".brandfy/guide.json",
    JSON.stringify(
      {
        schemaVersion: 1,
        name: "Marca Certa",
        summary: "Marca pronta para o dia a dia.",
        colors: [{ name: "Azul", token: "primary.500", use: "Destaque" }],
      },
      null,
      2,
    ),
  );

  const logoLight =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 64"><rect width="240" height="64" fill="#123456"/></svg>';
  const logoDark =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 64"><rect width="240" height="64" fill="#F2F8F9"/><circle cx="32" cy="32" r="12" fill="#FC5C7A"/></svg>';
  const icon =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#123456"/></svg>';
  await write("brand/logo/svg/logo-light.svg", logoLight);
  await write("brand/logo/svg/logo-dark.svg", logoDark);
  await write("brand/logo/svg/icon.svg", icon);
  await write(
    "brand/logo/svg/icon-light.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#123456"/></svg>',
  );
  await write(
    "brand/logo/svg/icon-dark.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#F2F8F9"/></svg>',
  );
  for (const name of ["logo-light.png", "logo-dark.png", "icon-light.png", "icon-dark.png"]) {
    const target = path.join(root, "brand/logo/png", name);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, pngBytes(64, 64));
  }

  await write("brand/README.md", "# Índice da marca\n\nO guia completo fica em BRAND.md, na raiz.\n");
  await write("brand/global.css", ':root { font-family: "Manrope", sans-serif; }\n');
  await write("brand/tokens.json", JSON.stringify({ fontFamily: "Manrope, sans-serif" }));
  await write("brand/tailwind-theme.js", "export default {};\n");
  await write("brand/manifest.json", JSON.stringify({ assets: [] }));
  await write("brand/accessibility.md", "# Acesso\n\nContraste conferido.\n");
  await write("brand/voice.md", "# Voz\n\nFrases curtas.\n");
  await write("brand/strategy.md", "# Estratégia\n\nClareza.\n");
  await write("brand/brand-guide.pdf", "%PDF-1.4 guia");
  await write("CHROMATIC.md", "# Cores\n\nOrigem e círculo cromático registrados.\n");
  await write(
    "BRAND.md",
    [
      "# Marca Certa",
      "",
      "Missão, Visão e Valores da marca. Voz, Logo, Cores, Tipografia, Acessibilidade e Governança.",
      "",
      "<!-- brandfy:guide:cores:start -->",
      "| Cor | Hex | Uso |",
      "| --- | --- | --- |",
      "| Azul | `#123456` | Destaque |",
      "<!-- brandfy:guide:cores:end -->",
      "",
    ].join("\n"),
  );
  await write(
    "brand/templates/post.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#123456"/><text font-family="Manrope, sans-serif" fill="#FFFFFF">Marca Certa</text></svg>',
  );

  // Guia e peças por último, mais novos que as origens.
  await write(
    "brand/guide/index.html",
    '<html><body><h1 style="color:#123456">Marca Certa</h1><p>Manrope Inter manrope.woff2 inter.woff2</p><svg><rect fill="#F2F8F9"/><circle fill="#FC5C7A"/></svg></body></html>',
  );
  await write("brand/templates/pecas/pecas.json", JSON.stringify({ brand: "Marca Certa", pieces: [] }));
  await write("brand/templates/pecas/index.html", "<html><body>Peças da Marca Certa</body></html>");

  return root;
}

/**
 * Roda a auditoria pela linha de comando e lê o JSON de saída.
 *
 * @param {string} root Raiz do projeto.
 * @returns {{ status: number, json: object, stdout: string, stderr: string }}
 */
function runAudit(root) {
  const result = spawnSync(
    process.execPath,
    [SCRIPT, "--project", root, "--json"],
    { encoding: "utf8" },
  );
  return {
    status: result.status,
    json: result.stdout ? JSON.parse(result.stdout) : null,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

/**
 * Calcula o hash de cada arquivo do projeto, para provar que nada mudou.
 *
 * @param {string} directory Pasta atual.
 * @param {string} [base] Raiz do projeto.
 * @returns {Promise<Map<string, string>>}
 */
async function hashTree(directory, base = directory) {
  const hashes = new Map();
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      for (const [key, value] of await hashTree(target, base)) hashes.set(key, value);
    } else if (entry.isFile()) {
      const bytes = await readFile(target);
      hashes.set(
        path.relative(base, target),
        createHash("sha256").update(bytes).digest("hex"),
      );
    }
  }
  return hashes;
}

test("projeto certo passa, relatório abre com o resultado e nada muda além do relatório", async () => {
  const root = await createPassingProject();
  try {
    const before = await hashTree(root);
    const run = runAudit(root);
    assert.equal(run.status, 0, run.stderr || run.stdout);
    assert.equal(run.json.result, "Pronta para publicar");
    assert.equal(run.json.counts.failures, 0);

    const report = await readFile(path.join(root, ".brandfy/audit.md"), "utf8");
    assert.match(report, /\*\*Resultado:\*\* Pronta para publicar/);
    assert.ok(report.indexOf("## O que corrigir antes de publicar") < report.indexOf("## Avisos"));
    assert.ok(report.indexOf("## Avisos") < report.indexOf("## O que está certo"));
    assert.ok(report.indexOf("## O que está certo") < report.indexOf("## O que só uma pessoa pode conferir"));

    const after = await hashTree(root);
    for (const [file, hash] of before) {
      assert.equal(after.get(file), hash, `arquivo alterado: ${file}`);
    }
    const newFiles = [...after.keys()].filter((file) => !before.has(file));
    assert.deepEqual(newFiles, [".brandfy/audit.md"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("terminal mostra resultado, quantidades e primeiros itens sem --json", async () => {
  const root = await createPassingProject();
  try {
    const result = spawnSync(process.execPath, [SCRIPT, "--project", root], {
      encoding: "utf8",
    });
    assert.equal(result.status, 0);
    assert.match(result.stdout, /Auditoria da marca: Pronta para publicar\./);
    assert.match(result.stdout, /Para corrigir: 0\. Avisos: 0\./);
    assert.match(result.stdout, /Relatório em /);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("campo por preencher em guide.json diz o arquivo e o campo", async () => {
  const root = await createPassingProject();
  try {
    const guidePath = path.join(root, ".brandfy/guide.json");
    const guide = JSON.parse(await readFile(guidePath, "utf8"));
    guide.summary = "Pendente";
    await writeFile(guidePath, JSON.stringify(guide), "utf8");

    const run = runAudit(root);
    assert.equal(run.status, 1);
    assert.ok(
      run.json.failures.some(
        (item) => item.includes(".brandfy/guide.json") && item.includes("summary"),
      ),
      run.json.failures.join("\n"),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("marcador em BRAND.md e em modelo SVG reprova com o arquivo certo", async () => {
  const root = await createPassingProject();
  try {
    const brandMd = await readFile(path.join(root, "BRAND.md"), "utf8");
    await writeFile(path.join(root, "BRAND.md"), `${brandMd}\nFoto: FOTO_OU_OBJETO\n`, "utf8");
    const svgPath = path.join(root, "brand/templates/post.svg");
    const svg = await readFile(svgPath, "utf8");
    await writeFile(svgPath, svg.replace("Marca Certa", "{{TITULO}}"), "utf8");

    const run = runAudit(root);
    assert.equal(run.status, 1);
    assert.ok(run.json.failures.some((item) => item.includes("BRAND.md") && item.includes("FOTO_OU_OBJETO")));
    assert.ok(run.json.failures.some((item) => item.includes("brand/templates/post.svg") && item.includes("{{...}}")));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("contato de exemplo em modelo é aviso e nas peças do guia vira um aviso só", async () => {
  const root = await createPassingProject();
  try {
    const svgPath = path.join(root, "brand/templates/post.svg");
    const svg = await readFile(svgPath, "utf8");
    await writeFile(svgPath, svg.replace("Marca Certa", "Seu nome"), "utf8");

    const guidePath = path.join(root, "brand/guide/index.html");
    const guide = await readFile(guidePath, "utf8");
    await writeFile(
      guidePath,
      guide.replace("</body>", "<p>Seu nome seuemail@suaempresa.com suaempresa.com</p></body>"),
      "utf8",
    );

    const run = runAudit(root);
    assert.equal(run.status, 0, run.json.failures.join("\n"));
    assert.ok(run.json.warnings.some((item) => item.includes("brand/templates/post.svg") && item.includes("Seu nome")));
    const guideWarnings = run.json.warnings.filter((item) =>
      item.includes("As peças do guia usam contatos de exemplo"),
    );
    assert.equal(guideWarnings.length, 1);
    assert.match(guideWarnings[0], /seuemail@suaempresa\.com/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("cor atual fora do guia reprova e arquivo mais novo que o guia é aviso", async () => {
  const root = await createPassingProject();
  try {
    const guidePath = path.join(root, "brand/guide/index.html");
    const guide = await readFile(guidePath, "utf8");
    await writeFile(guidePath, guide.replaceAll("#123456", "#654321"), "utf8");

    let run = runAudit(root);
    assert.equal(run.status, 1);
    assert.ok(
      run.json.failures.some(
        (item) => item.includes("brand/guide/index.html") && item.includes("#123456"),
      ),
      run.json.failures.join("\n"),
    );

    // Restaura o conteúdo e envelhece o guia: a data vira aviso, não reprovação.
    await writeFile(guidePath, guide, "utf8");
    const old = new Date(Date.now() - 600_000);
    await utimes(guidePath, old, old);
    run = runAudit(root);
    assert.equal(run.status, 0, run.json.failures.join("\n"));
    assert.ok(run.json.warnings.some((item) => item.includes("mais novo que o guia web")));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("cor fora da paleta em modelo SVG e no bloco do BRAND.md reprova com o arquivo", async () => {
  const root = await createPassingProject();
  try {
    const svgPath = path.join(root, "brand/templates/post.svg");
    const svg = await readFile(svgPath, "utf8");
    await writeFile(svgPath, svg.replace('fill="#123456"', 'fill="#AA00FF"'), "utf8");

    let run = runAudit(root);
    assert.equal(run.status, 1);
    assert.ok(run.json.failures.some((item) => item.includes("brand/templates/post.svg") && item.includes("#AA00FF")));
  } finally {
    await rm(root, { recursive: true, force: true });
  }

  const other = await createPassingProject();
  try {
    const brandMd = await readFile(path.join(other, "BRAND.md"), "utf8");
    await writeFile(
      path.join(other, "BRAND.md"),
      brandMd.replace("| Azul | `#123456` | Destaque |", "| Roxo | `#AA00FF` | Destaque |"),
      "utf8",
    );
    const run = runAudit(other);
    assert.equal(run.status, 1);
    assert.ok(run.json.failures.some((item) => item.includes("BRAND.md") && item.includes("#AA00FF")));
  } finally {
    await rm(other, { recursive: true, force: true });
  }
});

test("fonte fora da escolha em modelo e no CSS reprova com o arquivo", async () => {
  const root = await createPassingProject();
  try {
    const svgPath = path.join(root, "brand/templates/post.svg");
    const svg = await readFile(svgPath, "utf8");
    await writeFile(svgPath, svg.replace("Manrope", "Comic Sans MS"), "utf8");
    const run = runAudit(root);
    assert.equal(run.status, 1);
    assert.ok(run.json.failures.some((item) => item.includes("brand/templates/post.svg") && item.includes("Comic Sans MS")));
  } finally {
    await rm(root, { recursive: true, force: true });
  }

  const other = await createPassingProject();
  try {
    await writeFile(
      path.join(other, "brand/global.css"),
      ':root { font-family: "Papyrus", sans-serif; }\n',
      "utf8",
    );
    const run = runAudit(other);
    assert.equal(run.status, 1);
    assert.ok(run.json.failures.some((item) => item.includes("brand/global.css") && item.includes("Papyrus")));
  } finally {
    await rm(other, { recursive: true, force: true });
  }
});

test("arquivo de fonte e arquivo de licença que faltam reprovam com o nome", async () => {
  const root = await createPassingProject();
  try {
    await rm(path.join(root, "brand/fonts/manrope.woff2"));
    let run = runAudit(root);
    assert.equal(run.status, 1);
    assert.ok(run.json.failures.some((item) => item.includes("manrope.woff2")));
  } finally {
    await rm(root, { recursive: true, force: true });
  }

  const other = await createPassingProject();
  try {
    await rm(path.join(other, "brand/fonts/inter-OFL.txt"));
    const run = runAudit(other);
    assert.equal(run.status, 1);
    assert.ok(run.json.failures.some((item) => item.includes("inter-OFL.txt")));
  } finally {
    await rm(other, { recursive: true, force: true });
  }
});

test("logo com texto, script ou imagem externa reprova e versões iguais reprovam", async () => {
  const cases = [
    {
      file: "brand/logo/svg/logo-light.svg",
      add: "<text>Marca</text>",
      expect: "logo-light.svg",
    },
    {
      file: "brand/logo/svg/icon.svg",
      add: "<script>alert(1)</script>",
      expect: "icon.svg",
    },
    {
      file: "brand/logo/svg/logo-dark.svg",
      add: '<image href="https://exemplo.com/logo.png"/>',
      expect: "logo-dark.svg",
    },
  ];
  for (const item of cases) {
    const root = await createPassingProject();
    try {
      const target = path.join(root, item.file);
      const svg = await readFile(target, "utf8");
      await writeFile(target, svg.replace("</svg>", `${item.add}</svg>`), "utf8");
      const run = runAudit(root);
      assert.equal(run.status, 1, item.file);
      assert.ok(
        run.json.failures.some((failure) => failure.includes(item.expect)),
        `${item.file}: ${run.json.failures.join("\n")}`,
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }

  const root = await createPassingProject();
  try {
    const light = await readFile(path.join(root, "brand/logo/svg/logo-light.svg"), "utf8");
    await writeFile(path.join(root, "brand/logo/svg/logo-dark.svg"), light, "utf8");
    const run = runAudit(root);
    assert.equal(run.status, 1);
    assert.ok(run.json.failures.some((item) => item.includes("idênticas")));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("contraste baixo no par registrado da paleta reprova com a conta", async () => {
  const root = await createPassingProject();
  try {
    const palettePath = path.join(root, "brand/colors/palette.json");
    const palette = JSON.parse(await readFile(palettePath, "utf8"));
    palette.light.text = "#AAAAAA";
    await writeFile(palettePath, JSON.stringify(palette, null, 2), "utf8");

    const run = runAudit(root);
    assert.equal(run.status, 1);
    assert.ok(
      run.json.failures.some(
        (item) =>
          item.includes("brand/colors/palette.json") &&
          item.includes("#AAAAAA") &&
          item.includes("para 1"),
      ),
      run.json.failures.join("\n"),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("projeto antigo sem guide.json recebe um aviso único do guia e segue", async () => {
  const root = await createPassingProject();
  try {
    await rm(path.join(root, ".brandfy/guide.json"));
    await rm(path.join(root, "brand/guide"), { recursive: true, force: true });

    const run = runAudit(root);
    assert.equal(run.status, 0, run.json.failures.join("\n"));
    const guideWarnings = run.json.warnings.filter((item) =>
      item.includes("Guia web ainda não gerado"),
    );
    assert.equal(guideWarnings.length, 1);
    assert.match(guideWarnings[0], /build-guide\.mjs/);
    await stat(path.join(root, ".brandfy/audit.md"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("JSON inválido diz o arquivo, não quebra e ainda grava o relatório", async () => {
  const root = await createPassingProject();
  try {
    await writeFile(path.join(root, ".brandfy/guide.json"), "{ quebrado", "utf8");
    let run = runAudit(root);
    assert.equal(run.status, 1);
    assert.ok(
      run.json.failures.some(
        (item) => item.includes(".brandfy/guide.json") && item.includes("JSON válido"),
      ),
    );
    const report = await readFile(path.join(root, ".brandfy/audit.md"), "utf8");
    assert.match(report, /Precisa de correção/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }

  const other = await createPassingProject();
  try {
    await writeFile(path.join(other, ".brandfy/fonts.json"), "não é json", "utf8");
    const run = runAudit(other);
    assert.equal(run.status, 1);
    assert.ok(
      run.json.failures.some(
        (item) => item.includes(".brandfy/fonts.json") && item.includes("JSON válido"),
      ),
    );
  } finally {
    await rm(other, { recursive: true, force: true });
  }
});

test("linhas-guia do modelo não contam como cor fora da paleta", async () => {
  const root = await createPassingProject();
  try {
    const svgPath = path.join(root, "brand/templates/post.svg");
    const svg = await readFile(svgPath, "utf8");
    await writeFile(
      svgPath,
      svg.replace("</svg>", '<g id="guides" stroke="#E11D48"><path d="M0 0h9"/></g></svg>'),
      "utf8",
    );
    const run = runAudit(root);
    assert.equal(run.status, 0, run.json.failures.join("\n"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
