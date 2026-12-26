/** Preset folder color palette (hex) used by the color picker. */
export const FOLDER_COLORS = [
  '#0b57d0',
  '#0f9d58',
  '#f4b400',
  '#db4437',
  '#a142f4',
  '#00acc1',
  '#ff6d01',
  '#5f6368',
] as const;

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function isValidFolderColor(color: string): boolean {
  return HEX_COLOR.test(color);
}
