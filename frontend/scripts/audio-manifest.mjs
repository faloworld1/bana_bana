// Génère public/audio/wo/manifest.json à partir des fichiers audio présents dans ce dossier.
// Nom de fichier : <identifiant>--<empreinte du texte>.<ext> (ex. msg.assistantOrders.0--1a2b3c4d.mp3),
// tel que le télécharge la page /voix-wolof. Un fichier sans empreinte est ignoré.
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
  const match = /^(.+)--([0-9a-f]{8})$/.exec(file.slice(0, -extension.length));
  if (!match) {
    console.warn(`Ignoré (nom sans empreinte) : ${file}`);
    continue;
  }
  const [, id, fingerprint] = match;
  const previous = clips[id];
  if (!previous || PREFERENCE.indexOf(extension) < PREFERENCE.indexOf(extname(previous.file))) {
    clips[id] = { file, fingerprint };
  }
}
writeFileSync(join(dir, "manifest.json"), `${JSON.stringify({ clips }, null, 2)}\n`);
console.log(`${Object.keys(clips).length} clip(s) dans public/audio/wo/manifest.json`);
