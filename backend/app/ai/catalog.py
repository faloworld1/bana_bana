from typing import Literal, get_args

ProductCategory = Literal["legumes", "fruits", "cereales", "tubercules", "epices", "autres"]
CATEGORIES: tuple[str, ...] = get_args(ProductCategory)


def normalize_category(value: object) -> str:
    """Ramène toute valeur inconnue renvoyée par un modèle à « autres »."""
    if isinstance(value, str) and value.strip().lower() in CATEGORIES:
        return value.strip().lower()
    return "autres"
