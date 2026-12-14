// Only reviewed tables are eligible for delivery. Keep the existing output keys
// so a package report can be compared with its corresponding release receipt.
export const deliverySources = [
  ['production', 'publicRef'],
  ['recognition', 'recognitionRef'],
  ['mv-release', 'releasePortraitRef'],
  ['kissoflife-portrait', 'kissoflifePortraitRef'],
  ['wooah-aespa-portrait', 'wooahAespaPortraitRef'],
];
