// The faces the label textures in textures.js are drawn in. Nothing on the
// page asks for them before the scene first renders, so CanvasStackLazy
// loads them explicitly before mounting it. tests/labelFonts.test.js keeps
// this list and textures.js in step.
export const LABEL_FONTS = [
  '500 20px "IBM Plex Mono"',
  '600 20px "IBM Plex Mono"',
  '600 20px "Space Grotesk"',
  '700 20px "Space Grotesk"',
  '400 20px Inter',
];
