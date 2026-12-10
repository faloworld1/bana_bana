"""Banc d'essai de la reconnaissance vocale wolof (phase 1 du plan IA).

Usage, depuis le dossier backend/ :

    .venv/Scripts/python -m scripts.benchmark_asr --dataset asr_dataset --providers gemini,huggingface

Le dossier du jeu de test contient les audios et un fichier references.csv (UTF-8) :

    fichier,langue,reference
    agri_001.ogg,wo,Dama bëgg jaay 50 kilo tamaate 400 dërëm kilo bi

Les clés (GOOGLE_GEMINI_API_KEY, HF_ASR_ENDPOINT_URL, HF_API_TOKEN) sont lues dans backend/.env.
Résultats : <out>/details.csv (une ligne par audio et par fournisseur) et <out>/resume.md.
Les audios sont des données personnelles : ne les commitez pas (asr_dataset/ est ignoré par git).
"""

import argparse
import csv
import statistics
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path

from app.ai import asr
from app.ai.asr_metrics import char_errors, numbers_match, rate, word_errors

MIME_BY_EXTENSION = {
    "ogg": "audio/ogg",
    "opus": "audio/ogg",
    "webm": "audio/webm",
    "wav": "audio/wav",
    "mp3": "audio/mpeg",
    "m4a": "audio/mp4",
    "mp4": "audio/mp4",
    "aac": "audio/aac",
    "flac": "audio/flac",
}


@dataclass
class ProviderScore:
    name: str
    word_errors: int = 0
    words: int = 0
    char_errors: int = 0
    chars: int = 0
    numbers_ok: int = 0
    numbers_total: int = 0
    failures: int = 0
    latencies: list[float] = field(default_factory=list)

    def summary_row(self) -> list[str]:
        transcribed = len(self.latencies)
        return [
            self.name,
            str(transcribed + self.failures),
            f"{rate(self.word_errors, self.words):.1%}" if transcribed else "-",
            f"{rate(self.char_errors, self.chars):.1%}" if transcribed else "-",
            f"{self.numbers_ok}/{self.numbers_total}" if self.numbers_total else "-",
            f"{statistics.median(self.latencies):.1f} s" if self.latencies else "-",
            str(self.failures),
        ]


def read_references(dataset: Path) -> list[dict[str, str]]:
    path = dataset / "references.csv"
    if not path.exists():
        sys.exit(f"Fichier introuvable : {path}")
    with path.open(encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle))
    missing = {"fichier", "langue", "reference"} - set(rows[0].keys() if rows else ())
    if missing:
        sys.exit(f"Colonnes manquantes dans references.csv : {', '.join(sorted(missing))}")
    return rows


def load_audio(dataset: Path, filename: str) -> asr.AudioInput:
    path = (dataset / filename).resolve()
    if dataset.resolve() not in path.parents:
        raise ValueError(f"Chemin hors du jeu de test : {filename}")
    extension = path.suffix.lstrip(".").lower()
    mime_type = MIME_BY_EXTENSION.get(extension)
    if not mime_type:
        raise ValueError(f"Extension audio non prise en charge : {filename}")
    return asr.AudioInput(data=path.read_bytes(), mime_type=mime_type, extension=extension)


def run(dataset: Path, provider_names: list[str], out: Path) -> list[ProviderScore]:
    rows = read_references(dataset)
    providers = {name: asr.PROVIDERS[name] for name in provider_names}
    scores = {name: ProviderScore(name) for name in provider_names}
    out.mkdir(parents=True, exist_ok=True)

    with (out / "details.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(
            ["fichier", "langue", "fournisseur", "reference", "transcription", "wer", "nombres_ok", "latence_s", "erreur"]
        )
        for index, row in enumerate(rows, start=1):
            language = row["langue"].strip()
            if language not in ("fr", "wo"):
                print(f"[{index}] langue ignorée « {language} » pour {row['fichier']}")
                continue
            reference = row["reference"]
            try:
                audio = load_audio(dataset, row["fichier"].strip())
            except (OSError, ValueError) as exc:
                # Une ligne fautive ne doit pas faire perdre les mesures (payantes) déjà faites.
                for score in scores.values():
                    score.failures += 1
                writer.writerow([row["fichier"], language, "-", reference, "", "", "", "", f"fichier: {exc}"])
                print(f"[{index}/{len(rows)}] fichier ignoré : {exc}")
                continue
            for name, provider in providers.items():
                score = scores[name]
                started = time.perf_counter()
                try:
                    hypothesis = provider.transcribe(audio, language)
                except (asr.AsrNotConfigured, asr.AsrUnavailable) as exc:
                    score.failures += 1
                    writer.writerow([row["fichier"], language, name, reference, "", "", "", "", type(exc).__name__])
                    print(f"[{index}/{len(rows)}] {name}: échec ({type(exc).__name__})")
                    continue
                elapsed = time.perf_counter() - started
                w_err, w_total = word_errors(reference, hypothesis)
                c_err, c_total = char_errors(reference, hypothesis)
                numbers_ok = numbers_match(reference, hypothesis)
                score.word_errors += w_err
                score.words += w_total
                score.char_errors += c_err
                score.chars += c_total
                score.latencies.append(elapsed)
                if numbers_ok is not None:
                    score.numbers_total += 1
                    score.numbers_ok += int(numbers_ok)
                writer.writerow(
                    [
                        row["fichier"], language, name, reference, hypothesis,
                        f"{rate(w_err, w_total):.3f}",
                        "" if numbers_ok is None else ("oui" if numbers_ok else "non"),
                        f"{elapsed:.2f}", "",
                    ]
                )
                print(f"[{index}/{len(rows)}] {name}: WER {rate(w_err, w_total):.0%} en {elapsed:.1f} s")
    return list(scores.values())


def write_summary(scores: list[ProviderScore], out: Path) -> str:
    header = ["Fournisseur", "Audios", "WER", "CER", "Nombres exacts", "Latence médiane", "Échecs"]
    lines = [
        "# Banc d'essai reconnaissance vocale",
        "",
        "| " + " | ".join(header) + " |",
        "|" + "---|" * len(header),
    ]
    lines += ["| " + " | ".join(score.summary_row()) + " |" for score in scores]
    lines += [
        "",
        "WER et CER : plus bas = meilleur. « Nombres exacts » : audios dont tous les prix et quantités",
        "sont retrouvés dans l'ordre (critère prioritaire). Détails ligne par ligne : details.csv.",
    ]
    text = "\n".join(lines) + "\n"
    (out / "resume.md").write_text(text, encoding="utf-8")
    return text


def main(argv: list[str] | None = None) -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dataset", type=Path, required=True, help="dossier contenant references.csv et les audios")
    parser.add_argument("--providers", default="gemini,huggingface", help="liste séparée par des virgules")
    parser.add_argument("--out", type=Path, default=Path("asr_results"), help="dossier de sortie")
    args = parser.parse_args(argv)

    names = [name.strip() for name in args.providers.split(",") if name.strip()]
    unknown = [name for name in names if name not in asr.PROVIDERS]
    if unknown:
        parser.error(f"fournisseur inconnu : {', '.join(unknown)} (choix : {', '.join(asr.PROVIDERS)})")

    scores = run(args.dataset, names, args.out)
    print()
    print(write_summary(scores, args.out))


if __name__ == "__main__":
    main()
