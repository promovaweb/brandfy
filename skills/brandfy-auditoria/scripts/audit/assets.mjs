/**
 * Conferências de logo, cor, fonte e contraste.
 *
 * Lê os logos uma vez e compara modelos, blocos do BRAND.md, CSS e tokens
 * com a paleta e com as fontes escolhidas. Devolve também os logos lidos,
 * para a conferência do guia aproveitar a mesma leitura.
 */

import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";

import {
  collectHexColors,
  contrastRatio,
  extractFontFamilies,
  extractHexColors,
  formatRatio,
  normalizeHex,
  SYSTEM_FALLBACK_FONTS,
} from "./helpers.mjs";

/**
 * Informa se um caminho existe.
 *
 * @param {string} filePath Caminho absoluto.
 * @returns {Promise<boolean>}
 */
async function exists(filePath) {
  try { await access(filePath); return true; } catch { return false; }
}

/**
 * Lê um texto quando o arquivo existe. Devolve null na ausência.
 *
 * @param {string} filePath Caminho absoluto.
 * @returns {Promise<string | null>}
 */
async function readText(filePath) {
  try { return await readFile(filePath, "utf8"); } catch { return null; }
}

/**
 * Lista arquivos de uma pasta, com subpastas, filtrando pelas extensões.
 *
 * @param {string} directory Pasta absoluta.
 * @param {string[]} extensions Extensões aceitas, com ponto.
 * @returns {Promise<string[]>} Caminhos absolutos ordenados.
 */
async function listRecursive(directory, extensions) {
  if (!(await exists(directory))) return [];
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await listRecursive(target, extensions)));
    else if (entry.isFile() && extensions.some((e) => entry.name.endsWith(e))) files.push(target);
  }
  return files.sort();
}

/**
 * Confere logo, cor fora da paleta, fonte fora da escolha e contraste.
 *
 * @param {object} context Dados já lidos pela auditoria.
 * @returns {Promise<{ failures: string[], passed: string[], logos: object[], logoFiles: string[], families: object[] }>}
 */
export async function runAssetChecks({ project, brand, brandDirectory, palette, fonts, brandMd, templateFiles, rel }) {
  const failures = [];
  const passed = [];
  const fontsRel = ".brandfy/fonts.json";
  const paletteRel = `${brandDirectory}/colors/palette.json`;
  const logoFiles = await listRecursive(path.join(brand, "logo", "svg"), [".svg"]);
  const logos = [];
  for (const file of logoFiles) {
    logos.push({
      file,
      relative: rel(file),
      name: path.basename(file, ".svg"),
      source: (await readText(file)) ?? "",
    });
  }
  const logoColors = new Set();
  for (const logo of logos) {
    for (const hex of extractHexColors(logo.source)) logoColors.add(hex);
  }

  for (const logo of logos) {
    if (/<text\b/i.test(logo.source)) {
      failures.push(
        `O logo ${logo.relative} tem texto vivo em <text>. Converta o nome em curvas, para o desenho não mudar com a fonte instalada.`,
      );
    }
    if (/<script\b/i.test(logo.source)) {
      failures.push(
        `O logo ${logo.relative} tem <script>. Apague esse trecho e exporte o logo de novo.`,
      );
    }
    if (/<image\b/i.test(logo.source) || /data:image\//i.test(logo.source)) {
      failures.push(
        `O logo ${logo.relative} traz imagem embutida. Troque por desenho vetorial no arquivo de origem.`,
      );
    }
    if (
      /(?:href|src)\s*=\s*["']https?:\/\//i.test(logo.source) ||
      /url\(\s*["']?https?:\/\//i.test(logo.source)
    ) {
      failures.push(
        `O logo ${logo.relative} aponta para endereço externo. Guarde o desenho dentro do próprio arquivo SVG.`,
      );
    }
  }
  const logoByName = new Map(logos.map((logo) => [logo.name, logo]));
  for (const [light, dark] of [
    ["logo-light", "logo-dark"],
    ["icon-light", "icon-dark"],
  ]) {
    const a = logoByName.get(light);
    const b = logoByName.get(dark);
    if (a && b && a.source.replace(/\s+/g, " ").trim() === b.source.replace(/\s+/g, " ").trim()) {
      failures.push(
        `As versões ${a.relative} e ${b.relative} são idênticas. Exporte a versão escura com as cores do fundo escuro.`,
      );
    }
  }

  // Cor fora da paleta nos modelos e nos blocos de cores do BRAND.md.
  const paletteColors = palette ? collectHexColors(palette) : new Set();
  const allowedColors = new Set([...paletteColors, ...logoColors, "#000000", "#FFFFFF"]);
  if (palette) {
    for (const target of templateFiles.filter((file) => file.endsWith(".svg"))) {
      const source = (await readText(target)) ?? "";
      // As linhas-guia são apoio de edição e saem da peça final.
      const visible = source.replace(/<g\b[^>]*\bid=["']guides["'][\s\S]*?<\/g>/gi, "");
      for (const hex of extractHexColors(visible)) {
        if (!allowedColors.has(hex)) {
          failures.push(
            `O arquivo ${rel(target)} usa a cor ${hex}, que não está na paleta. Troque por uma cor de ${paletteRel} ou acrescente essa cor à paleta.`,
          );
        }
      }
    }
    if (brandMd !== null) {
      const block = brandMd.match(
        /<!-- brandfy:guide:cores:start -->([\s\S]*?)<!-- brandfy:guide:cores:end -->/,
      );
      if (block) {
        for (const hex of extractHexColors(block[1])) {
          if (!paletteColors.has(hex)) {
            failures.push(
              `O bloco de cores de BRAND.md mostra a cor ${hex}, que não está na paleta. Gere o guia de novo ou corrija ${paletteRel}.`,
            );
          }
        }
      }
    }
  }

  // Fonte fora da escolha, arquivo de fonte e licença.
  const families = Array.isArray(fonts?.families) ? fonts.families : [];
  const chosenFonts = new Set(
    families.map((family) => String(family?.name ?? "").trim().toLowerCase()).filter(Boolean),
  );
  if (fonts) {
    const fontTargets = [
      ...templateFiles.filter((file) => file.endsWith(".svg")),
      path.join(brand, "global.css"),
      path.join(brand, "tokens.json"),
    ];
    for (const target of fontTargets) {
      const source = await readText(target);
      if (source === null) continue;
      for (const family of extractFontFamilies(source)) {
        const key = family.toLowerCase();
        if (!chosenFonts.has(key) && !SYSTEM_FALLBACK_FONTS.has(key)) {
          failures.push(
            `O arquivo ${rel(target)} cita a fonte "${family}", que não é a fonte escolhida. Troque pela fonte de ${fontsRel} ou registre a nova fonte lá.`,
          );
        }
      }
    }
    for (const [index, family] of families.entries()) {
      const label = family?.name ? `"${family.name}"` : `de families[${index}]`;
      for (const entry of family?.files ?? []) {
        const fileName = path.basename(String(entry?.file ?? ""));
        if (!fileName || !(await exists(path.join(brand, "fonts", fileName)))) {
          failures.push(
            `O arquivo de fonte ${fileName || "(sem nome)"} da família ${label} não está em ${brandDirectory}/fonts/. Baixe essa fonte para ${brandDirectory}/fonts/.`,
          );
        }
      }
      if (Array.isArray(family?.files) && family.files.length === 0) {
        failures.push(
          `A família ${label} em ${fontsRel} não indica arquivo de fonte. Baixe a fonte para ${brandDirectory}/fonts/ e registre o arquivo.`,
        );
      }
      const licenseFile = String(family?.licenseFile ?? "").trim();
      if (!licenseFile) {
        failures.push(
          `A família ${label} em ${fontsRel} não indica o arquivo de licença. Guarde a licença em ${brandDirectory}/fonts/ e registre o caminho.`,
        );
      } else if (!(await exists(path.resolve(project, licenseFile)))) {
        failures.push(
          `O arquivo de licença ${licenseFile} da família ${label} não existe. Guarde esse arquivo no projeto.`,
        );
      }
    }
  }

  // Contraste dos pares que a paleta registra.
  if (palette) {
    let contrastOk = true;
    for (const themeName of ["light", "dark"]) {
      const theme = palette[themeName];
      if (!theme) continue;
      for (const [textKey, bgKey] of [
        ["text", "background"],
        ["text", "surface"],
        ["textMuted", "background"],
        ["textMuted", "surface"],
      ]) {
        const textHex = normalizeHex(theme[textKey]);
        const bgHex = normalizeHex(theme[bgKey]);
        if (!textHex || !bgHex) continue;
        const ratio = contrastRatio(textHex, bgHex);
        if (ratio < 4.5) {
          contrastOk = false;
          failures.push(
            `O contraste de ${themeName}.text${textKey === "textMuted" ? "Muted" : ""} (${textHex}) sobre ${themeName}.${bgKey} (${bgHex}) é ${formatRatio(ratio)}, abaixo de 4,5 para 1 em ${paletteRel}. Escureça o texto ou clareie o fundo nesse par.`,
          );
        }
      }
    }
    if (contrastOk) {
      passed.push(`Pares de texto e fundo da paleta com contraste de 4,5 para 1 ou mais.`);
    }
  }


  return { failures, passed, logos, logoFiles, families };
}
