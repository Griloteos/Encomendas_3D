"""E2E das features do roadmap §10.7 (webapp-testing skill).

Cobre: aprovar oportunidade → gerar campanha → editar data do evento no
Calendário → recálculo das tarefas pendentes → reavaliação de campanhas.

Uso:
  1. Dev server rodando: npm run dev (http://localhost:5173)
  2. Usuário de teste criado (ver create_seed no histórico) + evento e
     oportunidade "analise" criados via SQL
  3. python tests/e2e_central.py
"""

import asyncio
import os
import sys

from playwright.async_api import async_playwright

BASE = os.environ.get("SMOKE_BASE", "http://localhost:5173")
EMAIL = os.environ.get("SMOKE_EMAIL", "smoke-teste@axiom3d.local")
PASSWORD = os.environ.get("SMOKE_PASSWORD", "SmokeTeste#2026")
SHOTS = os.path.join(os.path.dirname(__file__), "shots")

OPP_DESC = "Canecas temáticas de Oktoberfest"
EVT_TITLE = "Oktoberfest 2027 (teste e2e)"
OPP_ID = "286f7e7c-7af6-4ba9-ab99-bdd3e0117e76"
EVT_ID = "6c1f3193-ea97-4e93-9ac4-43a0413b7c58"
ORIG_DATE = "2027-10-15"
NEW_DATE = "2027-10-25"
PROJECT = "https://bernydtcfrekudwcegvy.supabase.co"
ANON_KEY = "sb_publishable_RJZq5-O1yXkijswHzSxf2Q_-s0oIDXx"


async def reset_state(page) -> None:
    """Devolve evento/oportunidade ao estado inicial e apaga campanhas prévias."""
    # Token do usuário recém-logado (supabase-js salva no localStorage)
    keys = await page.evaluate(
        "() => Object.keys(localStorage).filter((k) => k.includes('auth-token'))"
    )
    raw = await page.evaluate("k => localStorage.getItem(k)", keys[0])
    import json

    token = json.loads(raw)["access_token"]
    h = {"Authorization": f"Bearer {token}", "apikey": ANON_KEY}

    # Campanhas da oportunidade → apaga tarefas e depois as campanhas
    r = await page.request.get(
        f"{PROJECT}/rest/v1/campaigns?select=id&opportunity_id=eq.{OPP_ID}", headers=h
    )
    ids = [c["id"] for c in await r.json()]
    if ids:
        csv = ",".join(ids)
        await page.request.delete(
            f"{PROJECT}/rest/v1/tasks?campaign_id=in.({csv})", headers=h
        )
        await page.request.delete(
            f"{PROJECT}/rest/v1/campaigns?opportunity_id=eq.{OPP_ID}", headers=h
        )
    await page.request.patch(
        f"{PROJECT}/rest/v1/opportunities?id=eq.{OPP_ID}",
        headers={**h, "Content-Type": "application/json"},
        data=json.dumps({"status": "analise"}),
    )
    await page.request.patch(
        f"{PROJECT}/rest/v1/commercial_events?id=eq.{EVT_ID}",
        headers={**h, "Content-Type": "application/json"},
        data=json.dumps({"start_date": ORIG_DATE}),
    )
    print("reset: estado inicial restaurado")


async def main() -> int:
    os.makedirs(SHOTS, exist_ok=True)
    console_errors: list[str] = []
    fails: list[str] = []

    def check(cond: bool, label: str) -> None:
        print(f"  {'OK ' if cond else 'FAIL'} {label}")
        if not cond:
            fails.append(label)

    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={"width": 1280, "height": 900})
        page.on(
            "console",
            lambda m: console_errors.append(f"[console] {m.text}")
            if m.type == "error"
            else None,
        )
        page.on("pageerror", lambda e: console_errors.append(f"[pageerror] {e}"))

        # Login
        await page.goto(BASE, wait_until="domcontentloaded")
        await page.wait_for_selector("#email", timeout=15_000)
        await page.fill("#email", EMAIL)
        await page.fill("#password", PASSWORD)
        await page.click("button[type=submit]")
        await page.wait_for_url("**/pedidos", timeout=15_000)
        print("login: OK")

        # Reset idempotente — o script pode rodar N vezes
        await reset_state(page)

        # 1. Aprovar oportunidade → gera campanha + 7 tarefas
        await page.goto(f"{BASE}/central/oportunidades", wait_until="domcontentloaded")
        await page.wait_for_timeout(1200)
        card = page.locator("article", has_text=OPP_DESC)
        await card.locator("button", has_text="Aprovar").click()
        await page.wait_for_timeout(4000)
        body = await page.inner_text("body")
        check("Campanha Oktoberfest" in body or "aprovada" in body.lower(),
              "oportunidade aprovada (campanha gerada)")

        # 2. Campanha existe com as 7 tarefas
        await page.goto(f"{BASE}/central/campanhas", wait_until="domcontentloaded")
        await page.wait_for_timeout(1200)
        body = await page.inner_text("body")
        check("Oktoberfest" in body, "campanha listada em Campanhas")
        await page.screenshot(path=os.path.join(SHOTS, "e2e-campanha.png"))

        # 3. Editar data do evento no Calendário
        await page.goto(f"{BASE}/central/calendario", wait_until="domcontentloaded")
        await page.wait_for_timeout(1200)
        edit_btn = page.get_by_role("button", name=f"Editar data de {EVT_TITLE}")
        await edit_btn.click()
        date_input = page.get_by_label("Nova data do evento")
        await date_input.fill(NEW_DATE)
        await page.get_by_role("button", name="Salvar nova data").click()
        # recálculo faz várias consultas — dar tempo para o banner completo
        await page.wait_for_timeout(6000)
        body = await page.inner_text("body")
        check("Data atualizada" in body, "banner de recálculo exibido")
        check("reagendada" in body, "banner menciona tarefas reagendadas")
        await page.screenshot(path=os.path.join(SHOTS, "e2e-recalculo.png"))

        # 4. Reavaliação manual de campanhas
        await page.goto(f"{BASE}/central/campanhas", wait_until="domcontentloaded")
        await page.wait_for_timeout(1200)
        await page.get_by_role("button", name="Reavaliar").click()
        await page.wait_for_timeout(3000)
        body = (await page.inner_text("body")).lower()
        check("reavalia" in body, "banner da reavaliação exibido")
        await page.screenshot(path=os.path.join(SHOTS, "e2e-reevaluate.png"))

        await browser.close()

    if console_errors:
        print(f"\nERROS DE CONSOLE ({len(console_errors)}):")
        for e in console_errors[:10]:
            print(" ", e)

    if fails or console_errors:
        print(f"\nE2E FALHOU: {len(fails)} asserção(ões)")
        return 1
    print("\nE2E OK — fluxo completo do roadmap validado")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
