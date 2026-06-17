/**
 * Génère les icônes PWA Bana-Bana.
 * Usage: node scripts/generate-icons.mjs
 */
import { writeFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, "..", "public", "icons");
mkdirSync(outDir, { recursive: true });

// PNG 192x192 minimal valide (fond vert #2D6A4F) — placeholder
// Remplacer par des icônes professionnelles en production
const createSimplePng = (size) => {
  // Utilise un PNG 1x1 vert étiré via canvas HTML n'est pas dispo en Node sans deps.
  // On écrit un SVG converti en référence pour le dev.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="#2D6A4F" rx="${size * 0.2}"/>
  <circle cx="${size / 2}" cy="${size / 2}" r="${size * 0.28}" fill="#E9C46A"/>
  <text x="50%" y="54%" text-anchor="middle" font-family="Arial,sans-serif" font-size="${size * 0.22}" font-weight="bold" fill="#1B4332">BB</text>
</svg>`;
  return svg;
};

for (const size of [192, 512]) {
  writeFileSync(join(outDir, `icon-${size}.svg`), createSimplePng(size));
  console.log(`Created icon-${size}.svg`);
}

console.log("Note: Pour la production PWA, convertissez en PNG (ex: sharp, Figma).");
