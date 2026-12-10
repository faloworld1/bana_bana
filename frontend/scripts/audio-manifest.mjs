// Génère public/audio/wo/manifest.json à partir des fichiers audio présents dans ce dossier.
// Le nom du fichier sans extension est l'identifiant du clip (ex. msg.assistantOrders.0.mp3).
// Usage : npm run audio:manifest
import { readdirSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AUDIO_EXTENSIONS = new Set([".mp3", ".ogg", ".webm", ".m4a"]);
// Si un clip existe en plusieurs formats, on garde le plus compatible (mp3 lu partout, y compris iPhone).
const PREFERENCE = [".mp3", ".m4a", ".ogg", ".webm"];

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "audio", "wo");
const clips = {};
for (const file of readdirSync(dir).sort()) {
  const extension = extname(file).toLowerCase();
  if (!AUDIO_EXTENSIONS.has(extension)) continue;
  const id = file.slice(0, -extension.length);
  const previous = clips[id];
  if (!previous || PREFERENCE.indexOf(extension) < PREFERENCE.indexOf(extname(previous))) clips[id] = file;
}
writeFileSync(join(dir, "manifest.json"), `${JSON.stringify({ clips }, null, 2)}\n`);
console.log(`${Object.keys(clips).length} clip(s) dans public/audio/wo/manifest.json`);
