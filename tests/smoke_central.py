"""Smoke test da Central Inteligente (webapp-testing skill).

Uso:
  1. Dev server rodando: npm run dev (http://localhost:5173)
  2. python tests/smoke_central.py

Cobre: login, as 5 páginas da Central, screenshot de cada, erros de console.
Saída não-zero se houver erro de console/pageerror.
"""

import asyncio
import os
import sys

from playwright.async_api import async_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from create_test_user import ensure_test_user  # noqa: E402

BASE = os.environ.get("SMOKE_BASE", "http://localhost:5173")
EMAIL = os.environ.get("SMOKE_EMAIL", "smoke-teste@axiom3dteste.com")
PASSWORD = os.environ.get("SMOKE_PASSWORD", "SmokeTeste#2026")
SHOTS = os.path.join(os.path.dirname(__file__), "shots")

ROTAS = [
    ("overview", "/central"),
    ("calendario", "/central/calendario"),
    ("oportunidades", "/central/oportunidades"),
    ("tarefas", "/central/tarefas"),
    ("campanhas", "/central/campanhas"),
]


async def main() -> int:
    os.makedirs(SHOTS, exist_ok=True)
    console_errors: list[str] = []

    # Usuário de teste garantido via Admin API (SUPABASE_SERVICE_KEY no .env)
    print(f"usuário de teste: {ensure_test_user()}")

    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={"width": 1280, "height": 800})
        page.on(
            "console",
            lambda m: console_errors.append(f"[console] {m.text}")
            if m.type == "error"
            else None,
        )
        page.on("pageerror", lambda e: console_errors.append(f"[pageerror] {e}"))
        page.on(
            "response",
            lambda r: console_errors.append(f"[http {r.status}] {r.url}")
            if r.status >= 400
            else None,
        )

        # Login (domcontentloaded: networkidle nunca fecha com o HMR do Vite)
        await page.goto(BASE, wait_until="domcontentloaded")
        await page.wait_for_selector("#email", timeout=15_000)
        await page.fill("#email", EMAIL)
        await page.fill("#password", PASSWORD)
        await page.click("button[type=submit]")
        await page.wait_for_url("**/pedidos", timeout=15_000)
        print("login: OK")

        # 5 páginas da Central
        for name, rota in ROTAS:
            await page.goto(BASE + rota, wait_until="domcontentloaded")
            await page.wait_for_timeout(1500)
            body = await page.inner_text("body")
            shot = os.path.join(SHOTS, f"{name}.png")
            await page.screenshot(path=shot, full_page=False)
            ok = len(body.strip()) > 100
            print(f"{name}: {'OK' if ok else 'VAZIA'} ({len(body)} chars)")

        await browser.close()

    if console_errors:
        print(f"\nERROS DE CONSOLE ({len(console_errors)}):")
        for e in console_errors[:20]:
            print(" ", e)
        return 1

    print("\nsem erros de console — SMOKE OK")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
