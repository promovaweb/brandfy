/**
 * Sincronização idempotente dos blocos gerados em BRAND.md a partir das
 * mesmas fontes únicas usadas pelo guia web e PDF.
 *
 * Atualiza somente o conteúdo entre os marcadores
 * `<!-- brandfy:guide:<bloco>:start -->` e `<!-- brandfy:guide:<bloco>:end -->`.
 * Nunca apaga texto autoral da pessoa.
 */

import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { hexToRgb } from "./color.mjs";

const BLOCK_ORDER = ["cores", "fontes", "logos", "arquivos"];

/**
 * Monta o conteúdo Markdown de cada bloco sincronizado.
 *
 * @param {object} data Dados consolidados da marca.
 * @param {Array<{ usage: string, format: string, fileName: string }>} downloadableFiles Arquivos publicados.
 * @returns {Record<string, string>}
 */
export function buildBrandMdBlocks(data, downloadableFiles) {
  const { resolvedColors, fonts, logos } = data;

  const coresLines =
    resolvedColors.length > 0
      ? [
          "| Cor | Hex | RGB | Uso |",
          "| --- | --- | --- | --- |",
          ...resolvedColors.map(
            (c) =>
              `| ${c.name} | \`${c.hex}\` | ${hexToRgb(c.hex).join(", ")} | ${c.use} |`,
          ),
        ]
      : ["Nenhuma cor principal definida em `.brandfy/guide.json`."];

  const fontRows = [];
  if (fonts.heading) {
    fontRows.push(
      `| Títulos | ${fonts.heading.name} | ${fonts.heading.weights.join(", ")} | ${fonts.heading.license || "Consultar pasta de fontes"} |`,
    );
  }
  if (fonts.body) {
    fontRows.push(
      `| Texto | ${fonts.body.name} | ${fonts.body.weights.join(", ")} | ${fonts.body.license || "Consultar pasta de fontes"} |`,
    );
  }
  const fontesLines =
    fontRows.length > 0
      ? [
          "| Papel | Família | Pesos | Licença |",
          "| --- | --- | --- | --- |",
          ...fontRows,
        ]
      : ["Nenhuma fonte declarada em `.brandfy/fonts.json`."];

  const logoRows = [];
  if (logos.icon) logoRows.push(`| Ícone com placa | \`${logos.icon.file}\` |`);
  if (logos.iconLight) {
    logoRows.push(`| Ícone para fundo claro | \`${logos.iconLight.file}\` |`);
  }
  if (logos.iconDark) {
    logoRows.push(`| Ícone para fundo escuro | \`${logos.iconDark.file}\` |`);
  }
  if (logos.logoLight) {
    logoRows.push(`| Logo para fundo claro | \`${logos.logoLight.file}\` |`);
  }
  if (logos.logoDark) {
    logoRows.push(`| Logo para fundo escuro | \`${logos.logoDark.file}\` |`);
  }
  const logosLines =
    logoRows.length > 0
      ? ["| Variante | Arquivo |", "| --- | --- |", ...logoRows]
      : ["Nenhum arquivo SVG de logo encontrado em `brand/logo/svg/`."];

  const arquivosLines = [
    "| Para usar em | Formato | Arquivo |",
    "| --- | --- | --- |",
    "| Guia navegável | HTML | `brand/guide/index.html` |",
    "| Guia em PDF | PDF | `brand/brand-guide.pdf` |",
    ...downloadableFiles.map(
      (file) =>
        `| ${file.usage} | ${file.format} | \`brand/guide/arquivos/${file.fileName}\` |`,
    ),
  ];

  return {
    cores: coresLines.join("\n"),
    fontes: fontesLines.join("\n"),
    logos: logosLines.join("\n"),
    arquivos: arquivosLines.join("\n"),
  };
}

/**
 * Aplica os blocos gerados ao texto de BRAND.md preservando integralmente o
 * conteúdo externo aos marcadores.
 *
 * @param {string} currentContent Conteúdo atual de BRAND.md.
 * @param {Record<string, string>} blocks Blocos gerados por buildBrandMdBlocks().
 * @returns {{ content: string, updatedBlocks: string[], appendedBlocks: string[] }}
 */
export function mergeBrandMdContent(currentContent, blocks) {
  let content = currentContent;
  const updatedBlocks = [];
  const appendedBlocks = [];

  for (const name of BLOCK_ORDER) {
    const startMarker = `<!-- brandfy:guide:${name}:start -->`;
    const endMarker = `<!-- brandfy:guide:${name}:end -->`;
    const startIndex = content.indexOf(startMarker);
    const endIndex = content.indexOf(endMarker);

    const replacement = `${startMarker}\n${blocks[name]}\n${endMarker}`;

    if (startIndex !== -1 && endIndex !== -1 && endIndex > startIndex) {
      content =
        content.slice(0, startIndex) +
        replacement +
        content.slice(endIndex + endMarker.length);
      updatedBlocks.push(name);
    } else {
      appendedBlocks.push(name);
    }
  }

  if (appendedBlocks.length > 0) {
    const titles = {
      cores: "Cores principais",
      fontes: "Fontes",
      logos: "Logos",
      arquivos: "Arquivos do guia",
    };
    const appendedSection = appendedBlocks
      .map(
        (name) =>
          `### ${titles[name]}\n\n<!-- brandfy:guide:${name}:start -->\n${blocks[name]}\n<!-- brandfy:guide:${name}:end -->`,
      )
      .join("\n\n");

    const separator = content.trim().length > 0 ? "\n\n" : "";
    const heading = /^##\s+Dados do guia\b/m.test(content)
      ? ""
      : "## Dados do guia\n\n";
    content = `${content.trimEnd()}${separator}${heading}${appendedSection}\n`;
  }

  return { content, updatedBlocks, appendedBlocks };
}

/**
 * Atualiza BRAND.md na raiz do projeto quando o arquivo existe.
 *
 * @param {string} projectRoot Raiz do projeto.
 * @param {object} data Dados consolidados da marca.
 * @param {Array<{ usage: string, format: string, fileName: string }>} downloadableFiles Arquivos publicados.
 * @returns {Promise<{ updated: boolean, path: string, updatedBlocks: string[], appendedBlocks: string[], warning: string | null }>}
 */
export async function syncBrandMd(projectRoot, data, downloadableFiles) {
  const brandMdPath = path.join(projectRoot, "BRAND.md");
  const blocks = buildBrandMdBlocks(data, downloadableFiles);
  const current = existsSync(brandMdPath)
    ? await readFile(brandMdPath, "utf8")
    : `# Marca ${data.guide.name}\n`;

  const { content, updatedBlocks, appendedBlocks } = mergeBrandMdContent(
    current,
    blocks,
  );

  await writeFile(brandMdPath, content, "utf8");

  const warning =
    appendedBlocks.length > 0
      ? `Aviso: BRAND.md não tinha marcadores para ${appendedBlocks.join(", ")}. Os blocos foram acrescentados no fim do arquivo sem apagar seu conteúdo.`
      : null;

  return {
    updated: true,
    path: brandMdPath,
    updatedBlocks,
    appendedBlocks,
    warning,
  };
}
