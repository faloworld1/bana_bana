"""Mesures de qualité de transcription pour le banc d'essai wolof.

- WER : taux d'erreur par mot (distance d'édition / nombre de mots de référence)
- CER : taux d'erreur par caractère
- nombres : les nombres dits (prix, quantités) sont-ils tous retrouvés, dans l'ordre ?
  C'est le critère le plus important pour Bana-Bana : un prix mal compris = une mauvaise vente.
"""

import re
import unicodedata

_PUNCTUATION = re.compile(r"[^\w\s']", flags=re.UNICODE)
_APOSTROPHES = str.maketrans({"’": "'", "‘": "'", "`": "'"})
_NUMBER = re.compile(r"\d+(?:[.,]\d+)?")


def normalize(text: str) -> str:
    """Minuscules, ponctuation retirée, espaces normalisés.
    Les accents sont conservés : en wolof, ë, é, ó, ñ changent le sens des mots."""
    text = unicodedata.normalize("NFC", text).translate(_APOSTROPHES).casefold()
    text = _PUNCTUATION.sub(" ", text)
    return " ".join(text.split())


def edit_distance(reference: list, hypothesis: list) -> int:
    previous = list(range(len(hypothesis) + 1))
    for i, ref_item in enumerate(reference, start=1):
        current = [i] + [0] * len(hypothesis)
        for j, hyp_item in enumerate(hypothesis, start=1):
            current[j] = min(
                previous[j] + 1,
                current[j - 1] + 1,
                previous[j - 1] + (ref_item != hyp_item),
            )
        previous = current
    return previous[-1]


def word_errors(reference: str, hypothesis: str) -> tuple[int, int]:
    """(erreurs, mots de référence) : à additionner sur le corpus pour un WER global."""
    ref_words = normalize(reference).split()
    return edit_distance(ref_words, normalize(hypothesis).split()), len(ref_words)


def char_errors(reference: str, hypothesis: str) -> tuple[int, int]:
    ref_chars = list(normalize(reference).replace(" ", ""))
    return edit_distance(ref_chars, list(normalize(hypothesis).replace(" ", ""))), len(ref_chars)


def numbers(text: str) -> list[str]:
    return [value.replace(",", ".") for value in _NUMBER.findall(text)]


def numbers_match(reference: str, hypothesis: str) -> bool | None:
    """True si tous les nombres de la référence sont retrouvés dans l'ordre ;
    None si la référence n'en contient pas (non applicable)."""
    expected = numbers(reference)
    if not expected:
        return None
    return numbers(hypothesis) == expected


def rate(errors: int, total: int) -> float:
    return errors / total if total else 0.0
