/**
 * Sanitização, validação de segurança, prefixação de IDs e preparo de SVGs
 * para inserção inline no HTML e exportação para arquivos/.
 */

/**
 * Escapa texto para uso seguro em HTML e atributos.
 *
 * @param {unknown} value Valor textual.
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Valida se o conteúdo SVG está livre de scripts, manipuladores de evento,
 * foreignObject e referências externas.
 *
 * @param {string} svgContent Conteúdo SVG bruto.
 * @param {string} [label="SVG"] Nome do arquivo para mensagens de erro.
 * @returns {void}
 */
export function validateSafeSvg(svgContent, label = "SVG") {
  if (typeof svgContent !== "string" || !/<svg\b/i.test(svgContent)) {
    throw new Error(`${label} não contém uma tag <svg> válida.`);
  }
  if (/<script\b/i.test(svgContent)) {
    throw new Error(`${label} contém <script>, o que não é permitido no guia.`);
  }
  if (/<foreignObject\b/i.test(svgContent)) {
    throw new Error(
      `${label} contém <foreignObject>, o que não é permitido no guia.`,
    );
  }
  if (/\bon[a-z]+\s*=/i.test(svgContent)) {
    throw new Error(
      `${label} contém atributo de evento (on*=), o que não é permitido no guia.`,
    );
  }
  if (/\b(?:javascript|vbscript)\s*:/i.test(svgContent)) {
    throw new Error(
      `${label} contém URL de script, o que não é permitido no guia.`,
    );
  }
  if (/@import\b/i.test(svgContent)) {
    throw new Error(
      `${label} contém @import externo, o que não é permitido no guia.`,
    );
  }

  const externalAttrPattern =
    /\b(?:xlink:)?(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  for (const match of svgContent.matchAll(externalAttrPattern)) {
    const target = (match[1] ?? match[2] ?? "").trim();
    if (!target || target.startsWith("#")) continue;
    throw new Error(
      `${label} contém referência externa (${target}), o que não é permitido no guia.`,
    );
  }

  const cssUrlPattern = /url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi;
  for (const match of svgContent.matchAll(cssUrlPattern)) {
    const target = (match[2] ?? "").trim();
    if (!target || target.startsWith("#")) continue;
    throw new Error(
      `${label} contém URL externa em estilo (${target}), o que não é permitido no guia.`,
    );
  }
}

/**
 * Extrai a proporção largura/altura de um SVG a partir do atributo viewBox.
 *
 * @param {string | undefined} svgContent Conteúdo SVG.
 * @returns {number | null} Proporção w/h ou null se indisponível.
 */
export function getSvgAspectRatio(svgContent) {
  if (typeof svgContent !== "string") return null;
  const match = svgContent.match(/\bviewBox\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  if (!match) return null;
  const parts = (match[1] ?? match[2] ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (parts.length !== 4 || !(parts[2] > 0) || !(parts[3] > 0)) return null;
  return parts[2] / parts[3];
}

/**
 * Escapa uma string para uso literal em RegExp.
 *
 * @param {string} value Texto original.
 * @returns {string}
 */
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Prefixa todos os atributos id e suas referências internas (url(#id),
 * href="#id", xlink:href="#id", aria-labelledby, aria-describedby) para que
 * múltiplas cópias do mesmo SVG no HTML não colidam.
 *
 * @param {string} svgContent Conteúdo SVG.
 * @param {string} prefix Prefixo único por inserção.
 * @returns {string}
 */
export function prefixSvgIds(svgContent, prefix) {
  const ids = new Set();
  for (const match of svgContent.matchAll(/\bid\s*=\s*(?:"([^"]+)"|'([^']+)')/g)) {
    const id = match[1] ?? match[2];
    if (id) ids.add(id);
  }
  if (ids.size === 0) return svgContent;

  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, "_");
  let output = svgContent;

  for (const id of ids) {
    const escaped = escapeRegExp(id);
    const nextId = `${safePrefix}${id}`;
    output = output
      .replace(
        new RegExp(`\\bid\\s*=\\s*"${escaped}"`, "g"),
        `id="${nextId}"`,
      )
      .replace(
        new RegExp(`\\bid\\s*=\\s*'${escaped}'`, "g"),
        `id='${nextId}'`,
      )
      .replace(
        new RegExp(`url\\(\\s*(["']?)#${escaped}\\1\\s*\\)`, "g"),
        `url(#${nextId})`,
      )
      .replace(
        new RegExp(`\\b(xlink:)?href\\s*=\\s*"#${escaped}"`, "g"),
        `$1href="#${nextId}"`,
      )
      .replace(
        new RegExp(`\\b(xlink:)?href\\s*=\\s*'#${escaped}'`, "g"),
        `$1href='#${nextId}'`,
      );
  }

  output = output.replace(
    /\b(aria-labelledby|aria-describedby)\s*=\s*"([^"]+)"/g,
    (_, attr, list) => {
      const updated = list
        .split(/\s+/)
        .map((token) => (ids.has(token) ? `${safePrefix}${token}` : token))
        .join(" ");
      return `${attr}="${updated}"`;
    },
  );

  return output;
}

/**
 * Prepara um SVG validado para inserção direta no HTML, removendo dimensões
 * fixas na raiz, prefixando IDs e aplicando acessibilidade adequada.
 *
 * @param {string} svgContent Conteúdo SVG bruto.
 * @param {{
 *   prefix: string,
 *   ariaLabel?: string,
 *   decorative?: boolean,
 *   label?: string,
 * }} options Opções de preparo.
 * @returns {string}
 */
export function prepareInlineSvg(
  svgContent,
  { prefix, ariaLabel = "", decorative = false, label = "SVG" },
) {
  validateSafeSvg(svgContent, label);

  let cleaned = svgContent
    .replace(/^\uFEFF/, "")
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<(title|desc)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .trim();

  cleaned = cleaned.replace(/<svg\b([^>]*)>/i, (_, attrs) => {
    const vbMatch = attrs.match(
      /\bviewBox\s*=\s*(?:"([^"]*)"|'([^']*)')/i,
    );
    let intrinsicAttrs = "";
    if (vbMatch) {
      const parts = (vbMatch[1] ?? vbMatch[2] ?? "")
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        intrinsicAttrs = ` width="${Math.ceil(parts[2])}" height="${Math.ceil(parts[3])}"`;
      }
    }

    let nextAttrs = attrs
      .replace(/\s+(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*')/gi, "")
      .replace(/\s+aria-labelledby\s*=\s*(?:"[^"]*"|'[^']*')/gi, "")
      .replace(/\s+aria-label\s*=\s*(?:"[^"]*"|'[^']*')/gi, "")
      .replace(/\s+aria-hidden\s*=\s*(?:"[^"]*"|'[^']*')/gi, "")
      .replace(/\s+role\s*=\s*(?:"[^"]*"|'[^']*')/gi, "");

    nextAttrs += intrinsicAttrs;

    if (decorative) {
      nextAttrs += ' aria-hidden="true"';
    } else if (ariaLabel) {
      nextAttrs += ` role="img" aria-label="${escapeHtml(ariaLabel)}"`;
    }
    return `<svg${nextAttrs}>`;
  });

  cleaned = cleaned.replace(/>\s+</g, "><");
  return prefixSvgIds(cleaned, prefix);
}

/**
 * Garante que um SVG exportado para arquivos/ seja seguro e contenha o
 * namespace XML padrão.
 *
 * @param {string} svgContent Conteúdo SVG bruto.
 * @param {string} [label="SVG"] Nome do arquivo para mensagens de erro.
 * @returns {string}
 */
export function prepareStandaloneSvg(svgContent, label = "SVG") {
  validateSafeSvg(svgContent, label);
  const trimmed = svgContent.trim();
  if (/\bxmlns\s*=/i.test(trimmed)) {
    return `${trimmed}\n`;
  }
  return `${trimmed.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"')}\n`;
}

/**
 * Cria uma cópia do logo com cores propositalmente trocadas para uso exclusivo
 * no cartão "Trocar as cores" da página de usos errados.
 *
 * @param {string} svgContent Conteúdo SVG original do logo.
 * @param {{ wrongColors: [string, string] }} theme Cores incorretas de demonstração.
 * @param {string} prefix Prefixo de IDs.
 * @param {string} ariaLabel Descrição acessível.
 * @returns {string}
 */
export function createWrongColorSvg(svgContent, theme, prefix, ariaLabel) {
  const inline = prepareInlineSvg(svgContent, {
    prefix,
    ariaLabel,
    label: "logo para exemplo de uso errado",
  });

  const [wrongA, wrongB] = theme.wrongColors;
  const colorsFound = [];
  const hexPattern = /#[0-9a-f]{3,6}\b/gi;
  for (const match of inline.matchAll(hexPattern)) {
    const color = match[0].toUpperCase();
    if (!colorsFound.includes(color)) {
      colorsFound.push(color);
    }
  }

  if (colorsFound.length === 0) {
    return inline.replace(/<svg\b([^>]*)>/i, `<svg$1 fill="${wrongA}">`);
  }

  let mutated = inline;
  colorsFound.forEach((color, index) => {
    const replacement = index % 2 === 0 ? wrongA : wrongB;
    mutated = mutated.replace(new RegExp(escapeRegExp(color), "gi"), replacement);
  });
  return mutated;
}
