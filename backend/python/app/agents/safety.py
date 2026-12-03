from datetime import datetime, timezone
from typing import Dict, List, Tuple


def evaluate_deterministic_safety(donation: Dict) -> Tuple[str, str, List[str], List[str]]:
    missing: List[str] = []
    flags: List[str] = []

    if not donation.get("title"):
        missing.append("Food name")
    if not donation.get("category"):
        missing.append("Food category")
    if not donation.get("total_quantity_kg") or float(donation["total_quantity_kg"]) <= 0:
        missing.append("Quantity (kg)")
    if not donation.get("prepared_at"):
        missing.append("Preparation time")
    if not donation.get("expires_at"):
        missing.append("Expiry time")
    if not donation.get("pickup_address"):
        missing.append("Collection address")

    if missing:
        return ("INFORMATION_REQUIRED", "high", ["Required safety fields missing."], missing)

    now = datetime.now(timezone.utc)
    exp_dt = datetime.fromisoformat(str(donation["expires_at"]).replace("Z", "+00:00"))
    prep_dt = datetime.fromisoformat(str(donation["prepared_at"]).replace("Z", "+00:00"))

    if exp_dt <= now:
        return ("EXPIRED", "high", ["Expiry timestamp has elapsed."], [])

    hours_since_prep = (now - prep_dt).total_seconds() / 3600.0
    category = str(donation.get("category", "")).lower()
    storage = str(donation.get("storage_condition", "hot_held"))
    is_perishable = any(k in category for k in ("cooked", "hot", "dairy", "meat"))

    if is_perishable and storage == "ambient_sealed":
        if hours_since_prep > 4:
            return (
                "REJECTED",
                "high",
                [f"Ambient perishable held {hours_since_prep:.1f}h (>4h limit)."],
                [],
            )
        return (
            "REQUIRES_HUMAN_REVIEW",
            "moderate",
            [f"Ambient perishable held {hours_since_prep:.1f}h; requires officer sign-off."],
            [],
        )

    flags.append("Passed deterministic expiry and storage temperature checks.")
    return ("ELIGIBLE", "low", flags, [])
