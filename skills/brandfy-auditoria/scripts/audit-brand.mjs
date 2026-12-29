/**
 * Audita a estrutura final da marca e escreve um relatório reproduzível.
 *
 * A auditoria não corrige arquivos. Ela aponta ausências, compara as peças
 * com as escolhas guardadas em palette.json, fonts.json e guide.json e
 * registra o que ainda falta conferir. O único arquivo gravado é o
 * relatório, em .brandfy/audit.md por padrão.
 *
 * Uso:
 *   node scripts/audit-brand.mjs --project . [--config .brandfy/config.yaml]
 *     [--report .brandfy/audit.md] [--json]
 */

import { createHash } from "node:crypto";
import { access, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { runNewChecks } from "./audit/checks.mjs";

/**
 * Interpreta os argumentos da linha de comando.
 *
 * @param {string[]} argv Argumentos após o caminho do script.
 * @returns {{ project: string, config: string, report: string, json: boolean }}
 */
function parseArguments(argv) {
  const options = {
    project: ".",
    config: ".brandfy/config.yaml",
    report: ".brandfy/audit.md",
    json: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    if (["--project", "--config", "--report"].includes(argv[index])) {
      const value = argv[index + 1];
      if (!value) throw new Error(`Informe o valor após ${argv[index]}.`);
      options[argv[index].slice(2)] = value;
      index += 1;
    } else if (argv[index] === "--json") {
      options.json = true;
    } else {
      throw new Error(`Argumento desconhecido: ${argv[index]}`);
    }
  }
  return options;
}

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
 * Lê um valor simples de um YAML plano, no formato chave: valor.
 *
 * @param {string} source Conteúdo do YAML.
 * @param {string} key Chave procurada.
 * @param {string} fallback Valor quando a chave não aparece.
 * @returns {string}
 */
function readYamlScalar(source, key, fallback) {
  const match = source.match(new RegExp(`^${key}:\\s*["']?([^"'\\n]+)["']?\\s*$`, "m"));
  return match ? match[1].trim() : fallback;
}

/**
 * Lista os arquivos de uma pasta com uma extensão, sem entrar em subpastas.
 *
 * @param {string} directory Pasta absoluta.
 * @param {string} extension Extensão com ponto.
 * @returns {Promise<string[]>}
 */
async function listFiles(directory, extension) {
  if (!(await exists(directory))) return [];
  return (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
    .map((entry) => path.join(directory, entry.name))
    .sort();
}

/**
 * Calcula o SHA-256 de um arquivo.
 *
 * @param {string} filePath Caminho absoluto.
 * @returns {Promise<string>}
 */
async function sha256(filePath) {
  return createHash("sha256").update(await readFile(filePath)).digest("hex");
}

/**
 * Lê largura e altura do cabeçalho IHDR de um PNG, sem programa externo.
 *
 * @param {string} filePath Caminho absoluto do PNG.
 * @returns {Promise<{ width: number, height: number } | null>}
 */
async function imageDimensions(filePath) {
  try {
    const bytes = await readFile(filePath);
    if (bytes.length < 24 || bytes.toString("ascii", 1, 4) !== "PNG") return null;
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  } catch {
    return null;
  }
}

/** O que fazer quando falta cada arquivo obrigatório. */
const REQUIRED_HELP = {
  "README.md": "Peça ao agente para criar o índice da marca (skill brandfy-setup)",
  "global.css": "Peça ao agente para gerar as cores para sites (skill brandfy-design-tokens)",
  "tokens.json": "Peça ao agente para gerar as cores para sites (skill brandfy-design-tokens)",
  "tailwind-theme.js": "Peça ao agente para gerar as cores para sites (skill brandfy-design-tokens)",
  "manifest.json": "Peça ao agente para exportar o logo (skill brandfy-ativos-logo)",
  "accessibility.md": "Peça ao agente para conferir o contraste das cores (skill brandfy-design-tokens)",
  "voice.md": "Peça ao agente para registrar o jeito de falar da marca (skill brandfy-voz)",
  "strategy.md": "Peça ao agente para registrar a estratégia (skill brandfy-estrategia)",
  "brand-guide.pdf": "Peça ao agente para gerar o guia da marca (skill brandfy-guia-pdf)",
};

const HUMAN_CHECKS = [
  "Abrir SVGs e PNGs nos fundos claro e escuro.",
  "Conferir área de proteção, tamanho mínimo, redução e monocromia.",
  "Revisar contraste nos componentes e nos arquivos rasterizados.",
  "Confirmar autoria, licença, consentimento de imagem e pesquisa do nome.",
  "Abrir o PDF, os templates sociais, o cabeçalho de email e as peças do YouTube.",
];

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const project = path.resolve(options.project);
  const configPath = path.resolve(project, options.config);
  const reportPath = path.resolve(project, options.report);
  const failures = [];
  const warnings = [];
  const passed = [];

  let config = "";
  if (await exists(configPath)) {
    config = await readFile(configPath, "utf8");
  } else {
    warnings.push(
      `A configuração ${path.relative(project, configPath)} não foi encontrada. A auditoria seguiu com a pasta brand/ e o arquivo BRAND.md.`,
    );
  }
  const brandDirectory = readYamlScalar(config, "brand_directory", "brand");
  const brand = path.resolve(project, brandDirectory);
  const brandDocument = path.resolve(
    project,
    readYamlScalar(config, "brand_document", "BRAND.md"),
  );
  const chromaticGuide = path.resolve(
    project,
    readYamlScalar(config, "chromatic_guide", "CHROMATIC.md"),
  );

  const requiredFiles = [
    "README.md",
    "global.css",
    "tokens.json",
    "tailwind-theme.js",
    "manifest.json",
    "accessibility.md",
    "voice.md",
    "strategy.md",
    "brand-guide.pdf",
  ];

  for (const relativePath of requiredFiles) {
    const target = path.join(brand, relativePath);
    if (!(await exists(target))) {
      failures.push(`Falta o arquivo ${brandDirectory}/${relativePath}. ${REQUIRED_HELP[relativePath]}.`);
    } else if ((await stat(target)).size === 0) {
      failures.push(`O arquivo ${brandDirectory}/${relativePath} está vazio. ${REQUIRED_HELP[relativePath]}.`);
    } else {
      passed.push(`${brandDirectory}/${relativePath}`);
    }
  }

  if (!(await exists(brandDocument))) {
    failures.push(`Falta o arquivo ${path.relative(project, brandDocument)}, com as regras da marca. Peça ao agente para criar (skill brandfy-manual).`);
  } else {
    passed.push(path.relative(project, brandDocument));
  }

  if (!(await exists(chromaticGuide))) {
    failures.push(`Falta o arquivo ${path.relative(project, chromaticGuide)}, com a origem das cores. Peça ao agente para criar (skill brandfy-design-tokens).`);
  } else {
    const chromatic = await readFile(chromaticGuide, "utf8");
    if (/Pendente\./u.test(chromatic)) {
      failures.push(
        `${path.relative(project, chromaticGuide)} ainda tem campos "Pendente": origem da cor, esquema do círculo cromático ou escolha sem registro.`,
      );
    } else {
      passed.push(path.relative(project, chromaticGuide));
    }
  }

  const indexPath = path.join(brand, "README.md");
  if (await exists(indexPath)) {
    const index = await readFile(indexPath, "utf8");
    if (!index.includes("BRAND.md")) {
      failures.push("brand/README.md precisa apontar para o BRAND.md da raiz.");
    }
    if (isLegacyManual(index)) {
      failures.push("brand/README.md ainda contém o manual antigo; deve ser somente índice.");
    }
  }

  const svgFiles = await listFiles(path.join(brand, "logo", "svg"), ".svg");
  const pngFiles = await listFiles(path.join(brand, "logo", "png"), ".png");
  // Com guia gerado e nenhum ícone em SVG, a marca usa só o nome: bastam as
  // versões clara e escura. O guia segue a mesma regra para achar o símbolo.
  const hasGuide = await exists(path.join(project, ".brandfy", "guide.json"));
  const hasSymbol = svgFiles.some((file) => path.basename(file).startsWith("icon"));
  const minimum = hasGuide && !hasSymbol ? 2 : 4;
  for (const [files, format] of [[svgFiles, "SVG"], [pngFiles, "PNG"]]) {
    if (files.length >= minimum) continue;
    const folder = `${brandDirectory}/logo/${format.toLowerCase()}/`;
    failures.push(
      `O logo tem ${files.length} de ${minimum} arquivos ${format} em ${folder}. Peça ao agente para exportar as versões que faltam (skill brandfy-ativos-logo).`,
    );
  }

  const requiredRoles = ["light", "dark"];
  for (const role of requiredRoles) {
    if (![...svgFiles, ...pngFiles].some((file) => path.basename(file).includes(role))) {
      failures.push(`Falta a versão do logo para fundo ${role === "light" ? "claro" : "escuro"} (${role}). Peça ao agente para exportar (skill brandfy-ativos-logo).`);
    }
  }

  for (const svg of svgFiles) {
    const source = await readFile(svg, "utf8");
    if (!source.includes("<svg") || !source.includes("viewBox=")) {
      failures.push(`${path.relative(project, svg)} não possui SVG e viewBox válidos.`);
    }
  }

  for (const png of pngFiles.slice(0, 12)) {
    const dimensions = await imageDimensions(png);
    if (!dimensions || dimensions.width < 16 || dimensions.height < 16) {
      failures.push(`Dimensão inválida em ${path.relative(project, png)}.`);
    }
  }

  const manifestPath = path.join(brand, "manifest.json");
  if (await exists(manifestPath)) {
    try {
      const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
      for (const asset of manifest.assets ?? []) {
        const target = path.resolve(brand, asset.path);
        if (!(await exists(target))) {
          failures.push(`O arquivo ${brandDirectory}/${asset.path} está na lista de ${brandDirectory}/manifest.json, mas não existe. Exporte o logo de novo.`);
        } else if (asset.sha256 && (await sha256(target)) !== asset.sha256) {
          failures.push(`O arquivo ${brandDirectory}/${asset.path} mudou depois da última exportação. Exporte o logo de novo para atualizar as cópias.`);
        }
      }
    } catch (error) {
      failures.push(`Não foi possível ler ${brandDirectory}/manifest.json: ${error.message}. Exporte o logo de novo.`);
    }
  }

  if (await exists(brandDocument)) {
    const manual = await readFile(brandDocument, "utf8");
    const missing = [];
    for (const heading of [
      "Missão",
      "Visão",
      "Valores",
      "Voz",
      "Logo",
      "Cores",
      "Tipografia",
      "Acessibilidade",
      "Governança",
    ]) {
      if (!manual.toLocaleLowerCase("pt-BR").includes(heading.toLocaleLowerCase("pt-BR"))) {
        missing.push(heading);
      }
    }
    if (missing.length > 0) {
      warnings.push(
        `${path.relative(project, brandDocument)} não fala de: ${missing.join(", ")}. Complete esses assuntos com o agente.`,
      );
    }
  }

  const fresh = await runNewChecks({ project, brand, brandDirectory });
  failures.push(...fresh.failures);
  warnings.push(...fresh.warnings);
  passed.push(...fresh.passed);

  const unique = (items) => [...new Set(items)];
  const finalFailures = unique(failures);
  const finalWarnings = unique(warnings);
  const finalPassed = unique(passed);

  const status =
    finalFailures.length > 0
      ? "Precisa de correção"
      : finalWarnings.length > 0
        ? "Pronta, com avisos"
        : "Pronta para publicar";
  const renderList = (items, empty) =>
    items.length ? items.map((item) => `- ${item}`).join("\n") : `- ${empty}`;
  const report = `# Auditoria da marca

**Resultado:** ${status}

## O que corrigir antes de publicar

${renderList(finalFailures, "Nada para corrigir antes de publicar.")}

## Avisos

${renderList(finalWarnings, "Nenhum aviso.")}

## O que está certo

${renderList(finalPassed, "Nenhum arquivo confirmado.")}

## O que só uma pessoa pode conferir

${HUMAN_CHECKS.map((item) => `- ${item}`).join("\n")}
`;

  await mkdir(path.dirname(reportPath), { recursive: true });
  await writeFile(reportPath, report, "utf8");

  const counts = {
    failures: finalFailures.length,
    warnings: finalWarnings.length,
    passed: finalPassed.length,
  };

  if (options.json) {
    console.log(
      JSON.stringify(
        {
          result: status,
          counts,
          failures: finalFailures,
          warnings: finalWarnings,
          passed: finalPassed,
          humanChecks: HUMAN_CHECKS,
          report: reportPath,
        },
        null,
        2,
      ),
    );
  } else {
    console.log(`Auditoria da marca: ${status}.`);
    console.log(
      `Para corrigir: ${counts.failures}. Avisos: ${counts.warnings}. Certos: ${counts.passed}.`,
    );
    const first = [...finalFailures, ...finalWarnings].slice(0, 3);
    for (const [index, item] of first.entries()) {
      console.log(`${index + 1}. ${item}`);
    }
    console.log(`Relatório em ${reportPath}.`);
  }

  if (finalFailures.length > 0) process.exitCode = 1;
}

/**
 * Identifica o formato antigo que colocava o manual dentro do README.
 *
 * @param {string} markdown Conteúdo do índice encontrado.
 * @returns {boolean} Indica se o arquivo ainda é um manual legado.
 */
function isLegacyManual(markdown) {
  return /##\s+(?:Conceito visual|Paleta essencial|Sistema digital|Governança)/iu.test(markdown)
    || /^#\s+(?:Manual|Marca)/mu.test(markdown);
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
