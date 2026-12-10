import asyncio
import unittest
from unittest.mock import patch
from uuid import UUID

from fastapi.testclient import TestClient

from app.main import app
from app.routers import orders
from app.routers.orders import DeliveryLocation
from app.config import settings


BUYER_ID = UUID("d4d7f0f3-e841-46fd-8f12-2704c81443aa")
PRODUCT_ID = UUID("9e1d0345-90d9-4c75-a940-704dd62b2570")
ORDER_ID = UUID("bdb3629c-1678-4f48-a5df-c9df9f20ebf9")


class OrderRouteTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.original_overrides = app.dependency_overrides.copy()
        self.original_rows = orders._service_rows
        self.original_route = orders._route_distance_meters
        self.original_rpc = orders._service_rpc
        self.original_payment_mode = settings.payment_mode
        app.dependency_overrides[orders._authenticated_user] = self.authenticated_buyer
        settings.payment_mode = "demo"

    def tearDown(self):
        app.dependency_overrides.clear()
        app.dependency_overrides.update(self.original_overrides)
        orders._service_rows = self.original_rows
        orders._route_distance_meters = self.original_route
        orders._service_rpc = self.original_rpc
        settings.payment_mode = self.original_payment_mode

    async def authenticated_buyer(self):
        return BUYER_ID

    def order_payload(self):
        return {
            "product_id": str(PRODUCT_ID),
            "quantite": 10,
            "adresse_livraison": "Dakar",
            "notes": None,
            "delivery_location": {"latitude": 14.7, "longitude": -17.4},
        }

    def test_order_uses_server_route_and_selected_tariff(self):
        async def service_rows(table, params):
            if table == "users":
                return [{"id": str(BUYER_ID), "role": "acheteur"}]
            if table == "products":
                return [
                    {
                        "id": str(PRODUCT_ID),
                        "user_id": "farmer-id",
                        "quantite": 100,
                        "statut": "disponible",
                    }
                ]
            if table == "farmer_locations":
                return [{"latitude": 14.6, "longitude": -17.5}]
            return []

        async def route(origin, destination):
            self.assertEqual(origin.latitude, 14.6)
            self.assertEqual(destination.latitude, 14.7)
            return 3500

        async def rpc(function, body):
            self.assertEqual(function, "place_order_with_delivery_quote")
            self.assertEqual(body["p_buyer_id"], str(BUYER_ID))
            self.assertEqual(body["p_delivery_fee_xof"], 1850)
            return {
                "id": str(ORDER_ID),
                "montant_produits": 8000,
                "frais_livraison_xof": 1850,
                "prix_total": 9850,
                "distance_livraison_m": 3500,
            }

        orders._service_rows = service_rows
        orders._route_distance_meters = route
        orders._service_rpc = rpc
        response = self.client.post("/api/v1/orders", json=self.order_payload())

        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["frais_livraison_xof"], 1850)
        self.assertEqual(response.json()["mode_paiement"], "demo")

    def test_order_requires_farmer_gps(self):
        async def service_rows(table, params):
            if table == "users":
                return [{"id": str(BUYER_ID), "role": "acheteur"}]
            if table == "products":
                return [
                    {
                        "id": str(PRODUCT_ID),
                        "user_id": "farmer-id",
                        "quantite": 100,
                        "statut": "disponible",
                    }
                ]
            return []

        orders._service_rows = service_rows
        response = self.client.post("/api/v1/orders", json=self.order_payload())
        self.assertEqual(response.status_code, 409)

    def test_demo_payment_calls_transactional_rpc(self):
        async def rpc(function, body):
            self.assertEqual(function, "simulate_order_payment")
            self.assertEqual(body, {"p_buyer_id": str(BUYER_ID), "p_order_id": str(ORDER_ID)})
            return "escrowe_demo"

        orders._service_rpc = rpc
        response = self.client.post(
            "/api/v1/payments/simulate",
            json={"order_id": str(ORDER_ID)},
        )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["statut"], "escrowe_demo")

    def test_live_order_creation_is_disabled(self):
        settings.payment_mode = "disabled"
        response = self.client.post("/api/v1/orders", json=self.order_payload())
        self.assertEqual(response.status_code, 503)

    def test_google_route_sends_only_coordinates(self):
        class FakeResponse:
            is_error = False

            @staticmethod
            def json():
                return {"routes": [{"distanceMeters": 3500}]}

        class FakeClient:
            def __init__(self, timeout):
                self.timeout = timeout

            async def __aenter__(self):
                return self

            async def __aexit__(self, *_):
                return None

            async def post(self, url, *, headers, json):
                self.assert_route_payload(url, headers, json)
                return FakeResponse()

            @staticmethod
            def assert_route_payload(url, headers, payload):
                assert url == orders.GOOGLE_ROUTES_URL
                assert headers["X-Goog-FieldMask"] == "routes.distanceMeters"
                assert payload["origin"]["location"]["latLng"]["latitude"] == 14.6
                assert payload["destination"]["location"]["latLng"]["latitude"] == 14.7
                assert "address" not in str(payload).lower()

        original_key = settings.google_maps_api_key
        settings.google_maps_api_key = "test-key"
        try:
            with patch("app.routers.orders.httpx.AsyncClient", FakeClient):
                distance = asyncio.run(
                    orders._route_distance_meters(
                        DeliveryLocation(latitude=14.6, longitude=-17.5),
                        DeliveryLocation(latitude=14.7, longitude=-17.4),
                    )
                )
        finally:
            settings.google_maps_api_key = original_key
        self.assertEqual(distance, 3500)


if __name__ == "__main__":
    unittest.main()
