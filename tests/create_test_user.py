"""Cria o usuário de teste dos E2Es via Supabase Admin API.

Requer `SUPABASE_SERVICE_KEY` no .env (Dashboard → Settings → API →
`sb_secret_...`) ou no ambiente. A chave é lida pelo script — não é
passada pela IA.

Uso standalone:  python tests/create_test_user.py
Uso como lib:    from create_test_user import ensure_test_user
"""

import json
import os
import sys
import urllib.error
import urllib.request

PROJECT = "https://bernydtcfrekudwcegvy.supabase.co"
ANON_KEY = "sb_publishable_RJZq5-O1yXkijswHzSxf2Q_-s0oIDXx"
EMAIL = os.environ.get("SMOKE_EMAIL", "smoke-teste@axiom3dteste.com")
PASSWORD = os.environ.get("SMOKE_PASSWORD", "SmokeTeste#2026")


def _load_service_key() -> str:
    key = os.environ.get("SUPABASE_SERVICE_KEY", "")
    if key:
        return key
    env_path = os.path.join(os.path.dirname(__file__), "..", ".env")
    try:
        with open(env_path, encoding="utf-8") as f:
            for line in f:
                if line.startswith("SUPABASE_SERVICE_KEY="):
                    return line.split("=", 1)[1].strip().strip('"').strip("'")
    except OSError:
        pass
    return ""


def _request(path: str, payload: dict, service_key: str) -> tuple[int, dict]:
    req = urllib.request.Request(
        f"{PROJECT}{path}",
        data=json.dumps(payload).encode(),
        headers={
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            return res.status, json.loads(res.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


def ensure_test_user() -> str:
    """Garante o usuário de teste; retorna 'criado' | 'existente'."""
    service_key = _load_service_key()
    if not service_key:
        raise SystemExit(
            "Falta SUPABASE_SERVICE_KEY no .env.\n"
            "Cole no .env: SUPABASE_SERVICE_KEY=sb_secret_... \n"
            "(Dashboard → Settings → API → Project API keys → service_role)"
        )

    status, body = _request(
        "/auth/v1/admin/users",
        {"email": EMAIL, "password": PASSWORD, "email_confirm": True},
        service_key,
    )
    if status in (200, 201):
        return "criado"
    if status == 422 and "already" in json.dumps(body).lower():
        return "existente"
    # Usuário já existe pode voltar como 400/409 dependendo da versão
    if status in (400, 409) and "already" in json.dumps(body).lower():
        return "existente"
    raise SystemExit(f"Admin API falhou ({status}): {body}")


if __name__ == "__main__":
    result = ensure_test_user()
    print(f"usuário de teste: {result} ({EMAIL})")
    sys.exit(0)
