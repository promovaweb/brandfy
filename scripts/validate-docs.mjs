/**
 * Confere a navegação e a cobertura do guia do usuário do Brandfy.
 *
 * A validação mantém o guia do usuário compatível com o build do ebook e
 * encontra links relativos quebrados antes que o Pandoc remova o destino.
 */

import { access, readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const versionedEbookPattern =
  /(?:^|\/)Brandfy-Guia-do-Usuario-v\d+(?:\.\d+)*(?:-[0-9A-Za-z.-]+)?\.(pdf|epub)(?:$|[#?\s])/i;

/**
 * Percorre um diretório e retorna os arquivos Markdown encontrados.
 *
 * @param {string} directory Diretório inicial.
 * @returns {Promise<string[]>} Caminhos absolutos ordenados.
 */
async function listMarkdown(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listMarkdown(target));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      files.push(target);
    }
  }
  return files.sort();
}

/**
 * Extrai destinos relativos escritos com a sintaxe comum de links Markdown.
 *
 * @param {string} source Conteúdo Markdown.
 * @returns {string[]} Destinos encontrados.
 */
function markdownLinks(source) {
  return [...source.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)]
    .map((match) => match[1])
    .filter((target) => !target.startsWith("#"))
    .filter((target) => !/^[a-z]+:/i.test(target));
}

/**
 * Localiza links Markdown que apontam para artefatos versionados do ebook.
 * Ignora blocos de código cercados e modelos com `v<versão>`.
 *
 * @param {string} source Conteúdo Markdown.
 * @param {string} relativeFile Caminho relativo do arquivo para a mensagem.
 * @returns {string[]} Mensagens de erro com arquivo, linha e alias correto.
 */
export function findVersionedEbookLinks(source, relativeFile) {
  const errors = [];
  const lines = source.split(/\r?\n/);
  let inFence = false;
  let fenceChar = "";

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = "";
      }
      continue;
    }

    if (inFence) continue;

    for (const match of line.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      const target = match[1].trim();
      const versionedMatch = target.match(versionedEbookPattern);
      if (!versionedMatch) continue;

      const extension = versionedMatch[1].toLowerCase();
      const alias = `ebook-brandfy.${extension}`;
      errors.push(
        `${relativeFile}:${index + 1} usa link versionado para o ebook (${target}); use o alias ${alias}.`,
      );
    }
  }

  return errors;
}

/**
 * Valida ordem de leitura, H1, links relativos e links de ebook na documentação.
 *
 * @param {string} baseRoot Raiz do repositório Brandfy.
 * @returns {Promise<{ errors: string[], chapters: number }>} Resultado da conferência.
 */
export async function validateDocs(baseRoot = root) {
  const docsDir = path.join(baseRoot, "docs");
  const docsRoot = path.join(docsDir, "user");
  const orderFile = path.join(docsRoot, "reading-order.txt");
  const ebooksReadme = path.join(baseRoot, "ebooks", "README.md");
  const errors = [];
  const ordered = (await readFile(orderFile, "utf8"))
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  const expected = (await listMarkdown(docsRoot))
    .map((file) => path.relative(baseRoot, file).split(path.sep).join("/"));

  if (new Set(ordered).size !== ordered.length) {
    errors.push("reading-order.txt contém páginas duplicadas.");
  }

  for (const file of expected) {
    if (!ordered.includes(file)) {
      errors.push(`Página da documentação fora da ordem de leitura: ${file}.`);
    }
  }

  for (const file of ordered) {
    if (!expected.includes(file)) {
      errors.push(`Página ordenada não existe ou não é Markdown: ${file}.`);
    }
  }

  for (const file of await listMarkdown(docsRoot)) {
    const source = await readFile(file, "utf8");
    const relativeFile = path.relative(baseRoot, file).split(path.sep).join("/");
    if (!source.startsWith("# ")) {
      errors.push(`${relativeFile} precisa começar com H1.`);
    }
    for (const target of markdownLinks(source)) {
      const cleanTarget = target.split("#", 1)[0];
      if (!cleanTarget) continue;
      try {
        await access(path.resolve(path.dirname(file), cleanTarget));
      } catch {
        errors.push(`${relativeFile} aponta para arquivo ausente: ${target}.`);
      }
    }
  }

  const ebookLinkFiles = await listMarkdown(docsDir);
  try {
    await access(ebooksReadme);
    ebookLinkFiles.push(ebooksReadme);
  } catch {
    // ebooks/README.md é opcional em fixtures mínimas de teste.
  }

  for (const file of ebookLinkFiles) {
    const source = await readFile(file, "utf8");
    const relativeFile = path.relative(baseRoot, file).split(path.sep).join("/");
    errors.push(...findVersionedEbookLinks(source, relativeFile));
  }

  return { errors, chapters: expected.length };
}

async function main() {
  const { errors, chapters } = await validateDocs(root);

  if (errors.length > 0) {
    console.error(errors.map((error) => `- ${error}`).join("\n"));
    process.exitCode = 1;
    return;
  }

  console.log(
    `Documentação validada: ${chapters} capítulos na edição portátil.`,
  );
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  await main();
}
