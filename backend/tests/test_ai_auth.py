import asyncio
import unittest

import httpx
from unittest.mock import AsyncMock, patch
from uuid import UUID

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from app import auth
from app.auth import AuthenticatedUser, SlidingWindowLimiter
from app.config import settings

USER_ID = UUID("1f0c5a9e-7f4e-4d5b-9a51-3b8f8d2c6e11")


def bearer(token: str = "user-token") -> HTTPAuthorizationCredentials:
    return HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)


class SlidingWindowLimiterTests(unittest.TestCase):
    def test_allows_up_to_limit_then_returns_wait_time(self):
        limiter = SlidingWindowLimiter(window_seconds=3600)
        self.assertIsNone(limiter.hit("u", 2, now=0))
        self.assertIsNone(limiter.hit("u", 2, now=10))
        self.assertEqual(limiter.hit("u", 2, now=20), 3581)

    def test_old_calls_leave_the_window(self):
        limiter = SlidingWindowLimiter(window_seconds=60)
        self.assertIsNone(limiter.hit("u", 1, now=0))
        self.assertIsNotNone(limiter.hit("u", 1, now=59))
        self.assertIsNone(limiter.hit("u", 1, now=60))

    def test_limits_are_per_user(self):
        limiter = SlidingWindowLimiter()
        self.assertIsNone(limiter.hit("a", 1, now=0))
        self.assertIsNone(limiter.hit("b", 1, now=0))


class AuthenticatedUserTests(unittest.TestCase):
    def setUp(self):
        patcher = patch.multiple(settings, supabase_url="https://example.supabase.co", supabase_anon_key="anon")
        patcher.start()
        self.addCleanup(patcher.stop)

    def run_auth(self, credentials):
        return asyncio.run(auth.authenticated_user(credentials))

    def test_missing_token_is_rejected_without_network(self):
        with patch.object(auth, "_supabase_get", AsyncMock()) as supabase_get:
            with self.assertRaises(HTTPException) as ctx:
                self.run_auth(None)
        self.assertEqual(ctx.exception.status_code, 401)
        supabase_get.assert_not_called()

    def test_missing_configuration_returns_503(self):
        with patch.object(settings, "supabase_url", ""):
            with self.assertRaises(HTTPException) as ctx:
                self.run_auth(bearer())
        self.assertEqual(ctx.exception.status_code, 503)

    def test_returns_user_with_role_using_the_users_own_token(self):
        async def supabase_get(path, token, params=None):
            self.assertEqual(token, "user-token")
            if path == "/auth/v1/user":
                return {"id": str(USER_ID)}
            self.assertEqual(path, "/rest/v1/users")
            self.assertEqual(params, {"id": f"eq.{USER_ID}", "select": "role"})
            return [{"role": "agriculteur"}]

        with patch.object(auth, "_supabase_get", supabase_get):
            user = self.run_auth(bearer())
        self.assertEqual(user, AuthenticatedUser(id=USER_ID, role="agriculteur"))

    def test_missing_profile_is_forbidden(self):
        async def supabase_get(path, token, params=None):
            return {"id": str(USER_ID)} if path == "/auth/v1/user" else []

        with patch.object(auth, "_supabase_get", supabase_get):
            with self.assertRaises(HTTPException) as ctx:
                self.run_auth(bearer())
        self.assertEqual(ctx.exception.status_code, 403)

    def test_malformed_user_payload_is_unauthorized(self):
        with patch.object(auth, "_supabase_get", AsyncMock(return_value={"id": "not-a-uuid"})):
            with self.assertRaises(HTTPException) as ctx:
                self.run_auth(bearer())
        self.assertEqual(ctx.exception.status_code, 401)


class AiUserTests(unittest.TestCase):
    def setUp(self):
        auth.ai_rate_limiter.reset()
        self.addCleanup(auth.ai_rate_limiter.reset)

    def test_buyers_cannot_use_ai_routes(self):
        with self.assertRaises(HTTPException) as ctx:
            asyncio.run(auth.ai_user(AuthenticatedUser(id=USER_ID, role="acheteur")))
        self.assertEqual(ctx.exception.status_code, 403)

    def test_farmers_and_drivers_are_allowed(self):
        for role in ("agriculteur", "livreur"):
            user = AuthenticatedUser(id=UUID(int=len(role)), role=role)
            self.assertEqual(asyncio.run(auth.ai_user(user)), user)

    def test_rate_limit_returns_429_with_retry_after(self):
        user = AuthenticatedUser(id=USER_ID, role="agriculteur")
        with patch.object(settings, "ai_rate_limit_per_hour", 2):
            asyncio.run(auth.ai_user(user))
            asyncio.run(auth.ai_user(user))
            with self.assertRaises(HTTPException) as ctx:
                asyncio.run(auth.ai_user(user))
        self.assertEqual(ctx.exception.status_code, 429)
        self.assertIn("Retry-After", ctx.exception.headers)


class SupabaseGetTests(unittest.TestCase):
    """Comportement HTTP réel de _supabase_get, avec un transport simulé."""

    def setUp(self):
        patcher = patch.multiple(settings, supabase_url="https://example.supabase.co/", supabase_anon_key="anon")
        patcher.start()
        self.addCleanup(patcher.stop)

    def call(self, handler):
        real_client = httpx.AsyncClient
        transport = httpx.MockTransport(handler)
        with patch.object(auth.httpx, "AsyncClient", lambda **kwargs: real_client(transport=transport, **kwargs)):
            return asyncio.run(auth._supabase_get("/auth/v1/user", "user-token"))

    def assert_status(self, handler, status):
        with self.assertRaises(HTTPException) as ctx:
            self.call(handler)
        self.assertEqual(ctx.exception.status_code, status)

    def test_sends_anon_key_and_user_token(self):
        def handler(request):
            self.assertEqual(str(request.url), "https://example.supabase.co/auth/v1/user")
            self.assertEqual(request.headers["apikey"], "anon")
            self.assertEqual(request.headers["Authorization"], "Bearer user-token")
            return httpx.Response(200, json={"id": str(USER_ID)})

        self.assertEqual(self.call(handler), {"id": str(USER_ID)})

    def test_rejected_token_is_401(self):
        for status in (401, 403):
            with self.subTest(status=status):
                self.assert_status(lambda request, s=status: httpx.Response(s, json={}), 401)

    def test_server_error_or_bad_json_is_502(self):
        self.assert_status(lambda request: httpx.Response(500, json={}), 502)
        self.assert_status(lambda request: httpx.Response(200, content=b"<html>"), 502)

    def test_network_error_is_502(self):
        def handler(request):
            raise httpx.ConnectError("down")

        self.assert_status(handler, 502)


if __name__ == "__main__":
    unittest.main()
