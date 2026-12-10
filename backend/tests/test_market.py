import unittest
from unittest.mock import patch
from uuid import UUID

import httpx
from fastapi.testclient import TestClient

from app.auth import AuthenticatedUser, authenticated_user
from app.config import settings
from app.main import app
from app.routers import market
from app.routers.market import search_stem, summarize_prices
from tests.safe_settings import isolate_settings

FARMER = AuthenticatedUser(id=UUID("1f0c5a9e-7f4e-4d5b-9a51-3b8f8d2c6e11"), role="agriculteur")


def rows(*pairs):
    """Une annonce par vendeur différent, sauf indication contraire."""
    return [{"prix_kg": price, "region": region, "user_id": f"vendeur-{index}"} for index, (price, region) in enumerate(pairs)]


class SearchStemTests(unittest.TestCase):
    def test_first_word_without_plural(self):
        self.assertEqual(search_stem("Tomates"), "tomate")
        self.assertEqual(search_stem("Oignons (violet)"), "oignon")
        self.assertEqual(search_stem("Pomme de terre"), "pomme")

    def test_qualifiers_hyphens_and_short_words(self):
        self.assertEqual(search_stem("Petit piment"), "piment")
        self.assertEqual(search_stem("Pommes-de-terre"), "pomme")
        self.assertEqual(search_stem("Maïs"), "maïs")
        self.assertEqual(search_stem("Riz"), "riz")

    def test_postgrest_syntax_is_removed(self):
        for name in ("*,eq.x", "a)", "12", "*,or(id.gt.0)", "tomate%_", "＊，（）"):
            with self.subTest(name=name):
                self.assertNotRegex(search_stem(name), r"[*,.()=]")


class SummarizePricesTests(unittest.TestCase):
    def test_region_first_when_enough_samples(self):
        hint = summarize_prices(rows((300, "Dakar"), (350, "Thiès"), (400, "thiès "), (500, "Thiès"), (1000, "Dakar")), "Thiès")
        self.assertEqual((hint.zone, hint.mediane, hint.bas, hint.haut, hint.nombre), ("region", 400, 375, 450, 3))

    def test_falls_back_to_national(self):
        hint = summarize_prices(rows((300, "Dakar"), (400, "Dakar"), (500, "Thiès")), "Kolda")
        self.assertEqual((hint.zone, hint.mediane), ("national", 400))

    def test_one_seller_cannot_set_the_market_price(self):
        same_seller = [{"prix_kg": price, "region": "Thiès", "user_id": "seul"} for price in (5000, 5000, 5000)]
        self.assertFalse(summarize_prices(same_seller, None).disponible)
        # Seule l'annonce la plus récente (la première) de chaque vendeur compte.
        mixed = same_seller + rows((300, "Dakar"), (400, "Dakar"))
        self.assertEqual(summarize_prices(mixed, None).haut, 2700)

    def test_unexpected_rows_are_ignored(self):
        hint = summarize_prices(["x", None, {"prix_kg": 300}] + rows((300, None), (400, None), (500, None)), "Thiès")
        self.assertEqual((hint.zone, hint.mediane), ("national", 400))

    def test_not_enough_data_means_no_suggestion(self):
        hint = summarize_prices(rows((300, "Dakar"), ("abc", "Dakar"), (0, "Dakar"), (None, "Dakar")), None)
        self.assertFalse(hint.disponible)
        self.assertIsNone(hint.mediane)
        self.assertEqual(hint.nombre, 1)


class PriceHintRouteTests(unittest.TestCase):
    def setUp(self):
        isolate_settings(self)
        patcher = patch.multiple(settings, supabase_url="https://example.supabase.co", supabase_anon_key="anon")
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client = TestClient(app)
        app.dependency_overrides[authenticated_user] = lambda: FARMER
        self.addCleanup(app.dependency_overrides.pop, authenticated_user, None)

    def with_supabase(self, handler):
        real_client = httpx.AsyncClient
        transport = httpx.MockTransport(handler)
        patcher = patch.object(market.httpx, "AsyncClient", lambda **kwargs: real_client(transport=transport, **kwargs))
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_queries_recent_products_and_returns_hint(self):
        seen = {}

        def handler(request):
            seen.update(request.url.params)
            self.assertEqual(request.url.path, "/rest/v1/products")
            return httpx.Response(200, json=rows((300, "Thiès"), (400, "Thiès"), (500, "Thiès")))

        self.with_supabase(handler)
        response = self.client.get(
            "/api/v1/prix-indicatif", params={"nom": "Tomates", "categorie": "legumes", "region": "Thiès"}
        )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["mediane"], 400)
        self.assertEqual(seen["nom"], "ilike.*tomate*")
        self.assertEqual(seen["categorie"], "eq.legumes")
        self.assertTrue(seen["created_at"].startswith("gte."))
        self.assertIn("user_id", seen["select"])

    def test_supabase_failure_is_502(self):
        self.with_supabase(lambda request: httpx.Response(500, json={}))
        response = self.client.get("/api/v1/prix-indicatif", params={"nom": "Mil", "categorie": "cereales"})
        self.assertEqual(response.status_code, 502)

    def test_unusable_name_skips_query(self):
        def handler(request):
            raise AssertionError("aucune requête attendue")

        self.with_supabase(handler)
        response = self.client.get("/api/v1/prix-indicatif", params={"nom": "**", "categorie": "cereales"})
        self.assertEqual(response.json()["disponible"], False)

    def test_invalid_category_is_rejected(self):
        response = self.client.get("/api/v1/prix-indicatif", params={"nom": "Mil", "categorie": "voitures"})
        self.assertEqual(response.status_code, 422)

    def test_requires_authentication(self):
        app.dependency_overrides.pop(authenticated_user, None)
        response = self.client.get("/api/v1/prix-indicatif", params={"nom": "Mil", "categorie": "cereales"})
        self.assertEqual(response.status_code, 401)


if __name__ == "__main__":
    unittest.main()
