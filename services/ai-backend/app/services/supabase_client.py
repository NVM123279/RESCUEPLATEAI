from typing import Any, Dict, Optional
from supabase import Client, create_client
from app.config import get_settings


def get_supabase_admin() -> Client:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_service_role_key:
        raise RuntimeError(
            "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured."
        )
    return create_client(settings.supabase_url, settings.supabase_service_role_key)


def persist_agent_run(record: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    client = get_supabase_admin()
    resp = client.table("agent_runs").insert(record).execute()
    return resp.data[0] if resp.data else None
