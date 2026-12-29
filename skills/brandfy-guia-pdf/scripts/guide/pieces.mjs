/**
 * Ponto de entrada das seções de peças de exemplo por canal e do catálogo
 * exportável em PNG.
 *
 * Mantém o contrato de `buildPieceSections(context)` esperado por `pages.mjs`
 * e expõe `buildExportablePieces(context)` para `export-pieces.mjs`.
 */

import { buildPiecesCatalog, renderPieceBox } from "./pieces/catalog.mjs";

export { renderPieceBox };

/**
 * Devolve as dez seções de peças de exemplo (entre "Tom por situação" e
 * "Arquivos") na ordem do guia aprovado:
 * Posts (4), Carrossel (5), Stories (4), Capas de vídeo (2), Apresentação (3),
 * Email (2), Cartão (2), Papelaria (2), Site e aplicativo (2), Avatar e ícones.
 *
 * @param {object} context Dados consolidados da marca, tema e auxiliares de SVG.
 * @returns {Array<object>}
 */
export function buildPieceSections(context) {
  return buildPiecesCatalog(context).sections;
}

/**
 * Devolve todas as peças exportáveis em PNG com dimensões reais por canal.
 *
 * @param {object} context Dados consolidados da marca, tema e auxiliares de SVG.
 * @returns {Array<object>}
 */
export function buildExportablePieces(context) {
  return buildPiecesCatalog(context).pieces;
}
