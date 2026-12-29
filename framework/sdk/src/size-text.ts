/** How F1 writes how much room something takes, such as `46 KB`. It is mostly an estimate, so it has few digits. */
export function sizeText(bytes: number): string {
  if (bytes === 0) return "nothing";
  if (bytes < 1000) return "under 1 KB";
  const [unit, size] = bytes < 999_500 ? ["KB", bytes / 1e3] : bytes < 999.5e6 ? ["MB", bytes / 1e6] : ["GB", bytes / 1e9];
  return `${size < 10 ? Math.round(size * 10) / 10 : Math.round(size)} ${unit}`;
}
