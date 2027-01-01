"""Captura as telas do calendário redesenhado (contorno colorido + texto)."""

import asyncio
import os

from playwright.async_api import async_playwright

SHOTS = os.path.join(os.path.dirname(__file__), "shots")


async def main() -> None:
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await b.new_page(viewport={"width": 1280, "height": 1000})
        errs: list[str] = []
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errs.append(str(e)))

        await page.goto("http://localhost:5173/", wait_until="domcontentloaded")
        await page.wait_for_selector("#email", timeout=15000)
        await page.fill("#email", "smoke-teste@axiom3dteste.com")
        await page.fill("#password", "SmokeTeste#2026")
        await page.click("button[type=submit]")
        await page.wait_for_url("**/pedidos", timeout=15000)

        await page.goto("http://localhost:5173/central/calendario", wait_until="domcontentloaded")
        await page.wait_for_timeout(3000)
        await page.screenshot(path=os.path.join(SHOTS, "cal2-janeiro.png"), full_page=True)

        # Navega por TECLADO (setas direcionais) até agosto/2027
        section = page.locator('section[aria-label="Calendário mensal"]')
        await section.focus()
        h2 = section.locator("h2").first
        for _ in range(14):
            label = (await h2.inner_text()).lower()
            if "agosto" in label and "2027" in label:
                break
            await page.keyboard.press("ArrowRight")
            await page.wait_for_timeout(350)
        print("MES APOS SETAS:", await h2.inner_text())
        await page.screenshot(path=os.path.join(SHOTS, "cal2-agosto.png"), full_page=True)

        # Dia 4: encomenda (laranja, prioridade) + tarefa (verde)
        day4 = page.get_by_role("button", name="2027-08-04: 1 encomenda(s), 1 tarefa(s)")
        n = await day4.count()
        print("dia 4 encontrado:", n)
        if n:
            await day4.click()
            await page.wait_for_timeout(600)
            await page.screenshot(path=os.path.join(SHOTS, "cal2-dia4.png"), full_page=True)

        print("ERROS:", errs[:5])
        await b.close()


asyncio.run(main())
