/**
 * Confere que a validação da documentação reprova links versionados do ebook
 * e aceita aliases permanentes ou modelos com `v<versão>`.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  findVersionedEbookLinks,
  validateDocs,
} from "../scripts/validate-docs.mjs";

/**
 * Monta um repositório temporário mínimo para exercitar `validateDocs`.
 *
 * @param {object} files Conteúdos dos arquivos Markdown.
 * @param {string} files.userReadme Conteúdo de `docs/user/README.md`.
 * @param {string} [files.developGuide] Conteúdo opcional de `docs/develop/guia.md`.
 * @param {string} files.ebooksReadme Conteúdo de `ebooks/README.md`.
 * @returns {Promise<string>} Caminho da pasta temporária.
 */
async function createDocsFixture({ userReadme, developGuide, ebooksReadme }) {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "brandfy-docs-test-"));
  await mkdir(path.join(tempRoot, "docs", "user"), { recursive: true });
  await mkdir(path.join(tempRoot, "docs", "develop"), { recursive: true });
  await mkdir(path.join(tempRoot, "ebooks"), { recursive: true });

  await writeFile(
    path.join(tempRoot, "docs", "user", "reading-order.txt"),
    "docs/user/README.md\n",
    "utf8",
  );
  await writeFile(
    path.join(tempRoot, "docs", "user", "README.md"),
    userReadme,
    "utf8",
  );
  if (developGuide) {
    await writeFile(
      path.join(tempRoot, "docs", "develop", "guia.md"),
      developGuide,
      "utf8",
    );
  }
  await writeFile(
    path.join(tempRoot, "ebooks", "README.md"),
    ebooksReadme,
    "utf8",
  );
  await writeFile(path.join(tempRoot, "ebooks", "ebook-brandfy.pdf"), "", "utf8");
  await writeFile(path.join(tempRoot, "ebooks", "ebook-brandfy.epub"), "", "utf8");
  await writeFile(
    path.join(tempRoot, "ebooks", "Brandfy-Guia-do-Usuario-v1.4.1.pdf"),
    "",
    "utf8",
  );
  await writeFile(
    path.join(tempRoot, "ebooks", "Brandfy-Guia-do-Usuario-v1.1.0.epub"),
    "",
    "utf8",
  );

  return tempRoot;
}

test("reprova links versionados do ebook em docs/ e ebooks/README.md", async () => {
  const tempRoot = await createDocsFixture({
    userReadme: [
      "# Guia",
      "",
      "Baixe o [PDF](../../ebooks/Brandfy-Guia-do-Usuario-v1.4.1.pdf).",
    ].join("\n"),
    developGuide: [
      "# Referência",
      "",
      "Veja o [EPUB](../../ebooks/Brandfy-Guia-do-Usuario-v1.1.0.epub).",
    ].join("\n"),
    ebooksReadme: [
      "# Ebooks",
      "",
      "- [PDF](Brandfy-Guia-do-Usuario-v1.4.1.pdf)",
      "- [EPUB](Brandfy-Guia-do-Usuario-v1.1.0.epub)",
    ].join("\n"),
  });

  try {
    const { errors } = await validateDocs(tempRoot);
    assert.equal(errors.length, 4);
    assert.ok(
      errors.some(
        (message) =>
          message.includes("docs/user/README.md:3") &&
          message.includes("ebook-brandfy.pdf"),
      ),
    );
    assert.ok(
      errors.some(
        (message) =>
          message.includes("docs/develop/guia.md:3") &&
          message.includes("ebook-brandfy.epub"),
      ),
    );
    assert.ok(
      errors.some(
        (message) =>
          message.includes("ebooks/README.md:3") &&
          message.includes("ebook-brandfy.pdf"),
      ),
    );
    assert.ok(
      errors.some(
        (message) =>
          message.includes("ebooks/README.md:4") &&
          message.includes("ebook-brandfy.epub"),
      ),
    );
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test("aceita aliases permanentes e modelos com v<versão> em texto ou bloco de código", async () => {
  const tempRoot = await createDocsFixture({
    userReadme: [
      "# Guia",
      "",
      "Baixe o [PDF](../../ebooks/ebook-brandfy.pdf)",
      "ou o [EPUB](../../ebooks/ebook-brandfy.epub).",
      "",
      "O arquivo gerado segue `Brandfy-Guia-do-Usuario-v<versão>.pdf`.",
    ].join("\n"),
    ebooksReadme: [
      "# Ebooks",
      "",
      "- [PDF vigente](ebook-brandfy.pdf)",
      "- [EPUB vigente](ebook-brandfy.epub)",
      "",
      "```text",
      "Brandfy-Guia-do-Usuario-v<versão>.pdf",
      "Brandfy-Guia-do-Usuario-v<versão>.epub",
      "```",
    ].join("\n"),
  });

  try {
    const { errors } = await validateDocs(tempRoot);
    assert.deepEqual(errors, []);
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test("findVersionedEbookLinks ignora blocos de código e aceita modelo v<versão>", () => {
  const source = [
    "Modelo em linha: `brandfy/ebooks/Brandfy-Guia-do-Usuario-v<versão>.pdf`.",
    "Link com modelo: [PDF](Brandfy-Guia-do-Usuario-v<versão>.pdf).",
    "```markdown",
    "[Exemplo](Brandfy-Guia-do-Usuario-v1.5.1.pdf)",
    "```",
  ].join("\n");

  assert.deepEqual(findVersionedEbookLinks(source, "ebooks/README.md"), []);
});
