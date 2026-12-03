import json
import time
from typing import Any, Dict, List, TypedDict
from google import genai
from google.genai import types
from langgraph.graph import END, StateGraph
from app.config import get_settings
from app.agents.safety import evaluate_deterministic_safety


class RescueWorkflowState(TypedDict, total=False):
    donation: Dict[str, Any]
    verified_ngos: List[Dict[str, Any]]
    safety_status: str
    risk_level: str
    safety_flags: List[str]
    missing_fields: List[str]
    recommendations: List[Dict[str, Any]]
    orchestrator_summary: str


def _get_genai_client() -> genai.Client:
    settings = get_settings()
    if not settings.gemini_api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured.")
    return genai.Client(api_key=settings.gemini_api_key)


def classify_food_with_gemini(
    title: str, description: str, category: str, packaging_type: str
) -> Dict[str, Any]:
    settings = get_settings()
    client = _get_genai_client()
    started = time.time()

    prompt = (
        "Classify this food donation without inventing weights, preparation times, or safety clearance. "
        f"Name: {title} | Category: {category} | Packaging: {packaging_type} | Description: {description}"
    )

    resp = client.models.generate_content(
        model=settings.gemini_model,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
        ),
    )
    data = json.loads(resp.text or "{}")
    return {
        "standardizedCategory": data.get("standardizedCategory", category),
        "missingInformation": data.get("missingInformation", []),
        "allergenWarnings": data.get("allergenWarnings", []),
        "summary": data.get("summary", "Classified donation submission."),
        "latencyMs": int((time.time() - started) * 1000),
    }


def _safety_node(state: RescueWorkflowState) -> RescueWorkflowState:
    status, risk, flags, missing = evaluate_deterministic_safety(state["donation"])
    return {
        "safety_status": status,
        "risk_level": risk,
        "safety_flags": flags,
        "missing_fields": missing,
    }


def _matching_node(state: RescueWorkflowState) -> RescueWorkflowState:
    if state.get("safety_status") != "ELIGIBLE":
        return {
            "recommendations": [],
            "orchestrator_summary": f"Halted matching: safety status is {state.get('safety_status')}.",
        }

    ngos = state.get("verified_ngos", [])
    if not ngos:
        return {
            "recommendations": [],
            "orchestrator_summary": "No verified NGOs with open capacity found in database.",
        }

    settings = get_settings()
    client = _get_genai_client()
    donation = state["donation"]
    available_kg = float(donation["total_quantity_kg"]) - float(donation.get("allocated_quantity_kg", 0))

    ngo_lines = "\n".join(
        f"id={n['id']} | name={n['name']} | zone={n['zone']} | capacity={n.get('remaining_capacity_kg', 0)}"
        for n in ngos
    )
    resp = client.models.generate_content(
        model=settings.gemini_model,
        contents=(
            "Rank ONLY from the verified NGO list below. Never invent NGOs or exceed capacity.\n"
            f"AvailableKg={available_kg}, Zone={donation.get('pickup_zone')}\n{ngo_lines}"
        ),
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    parsed = json.loads(resp.text or "{}")
    valid_ids = {str(n["id"]) for n in ngos}
    recs = [r for r in parsed.get("recommendations", []) if str(r.get("ngoId")) in valid_ids]
    return {
        "recommendations": recs,
        "orchestrator_summary": parsed.get("orchestratorSummary", "Ranked verified NGOs."),
    }


def build_orchestrator_graph():
    graph = StateGraph(RescueWorkflowState)
    graph.add_node("safety_agent", _safety_node)
    graph.add_node("matching_agent", _matching_node)
    graph.set_entry_point("safety_agent")
    graph.add_edge("safety_agent", "matching_agent")
    graph.add_edge("matching_agent", END)
    return graph.compile()


def forecast_demand_with_gemini(
    city: str,
    donations: List[Dict[str, Any]],
    ngo_requests: List[Dict[str, Any]],
) -> Dict[str, Any]:
    if len(donations) < 2:
        return {
            "sufficientData": False,
            "city": city,
            "summary": "At least 2 recorded donations are required before forecasting.",
            "forecasts": [],
        }

    settings = get_settings()
    client = _get_genai_client()
    payload = {
        "city": city,
        "donationsCount": len(donations),
        "donations": donations[:50],
        "openNgoRequests": ngo_requests[:50],
    }
    resp = client.models.generate_content(
        model=settings.gemini_model,
        contents=(
            "Forecast food surplus and NGO demand ONLY from these real historical records. "
            "Never invent zones or organizations not present in the dataset.\n"
            + json.dumps(payload)
        ),
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    parsed = json.loads(resp.text or "{}")
    return {
        "sufficientData": True,
        "city": city,
        "summary": parsed.get("summary", f"Forecast grounded on {len(donations)} recorded donations."),
        "forecasts": parsed.get("forecasts", []),
    }


def coordinate_rescue_with_gemini(
    mission_id: str,
    pickup_zone: str,
    delivery_zone: str,
    volunteers: List[Dict[str, Any]],
) -> Dict[str, Any]:
    if not volunteers:
        return {
            "missionId": mission_id,
            "availableVolunteers": [],
            "recommendedVolunteerId": None,
            "note": "No verified, currently available volunteers found in database.",
        }

    settings = get_settings()
    client = _get_genai_client()
    resp = client.models.generate_content(
        model=settings.gemini_model,
        contents=(
            "Rank ONLY from these verified, currently available volunteers for dispatch. "
            "Never invent volunteer IDs.\n"
            f"Mission={mission_id} | PickupZone={pickup_zone} | DeliveryZone={delivery_zone}\n"
            + json.dumps(volunteers)
        ),
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    parsed = json.loads(resp.text or "{}")
    valid_ids = {str(v["id"]) for v in volunteers}
    rec_id = parsed.get("recommendedVolunteerId")
    if rec_id not in valid_ids:
        rec_id = str(volunteers[0]["id"])
    return {
        "missionId": mission_id,
        "availableVolunteers": volunteers,
        "recommendedVolunteerId": rec_id,
        "note": parsed.get("rationale", "Ranked from verified available volunteers in database."),
    }


def verify_delivery_with_gemini(
    mission: Dict[str, Any],
    delivered_kg: float,
    evidence_notes: str,
) -> Dict[str, Any]:
    if not mission.get("pickup_token_used"):
        raise ValueError("Pickup token has not been verified yet.")

    settings = get_settings()
    client = _get_genai_client()
    allocated_kg = float(mission.get("allocated_quantity_kg", 0))
    discrepancy_kg = round(allocated_kg - float(delivered_kg), 2)
    resp = client.models.generate_content(
        model=settings.gemini_model,
        contents=(
            "Summarize this real delivery verification check. Do not fabricate missing weights or signatures.\n"
            f"MissionId={mission.get('id')} | AllocatedKg={allocated_kg} | DeliveredKg={delivered_kg} | "
            f"DiscrepancyKg={discrepancy_kg} | PickupTokenUsed={mission.get('pickup_token_used')} | Notes={evidence_notes}"
        ),
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    parsed = json.loads(resp.text or "{}")
    return {
        "missionId": mission.get("id"),
        "verified": abs(discrepancy_kg) <= 0.5,
        "deliveredKg": delivered_kg,
        "discrepancyKg": discrepancy_kg,
        "summary": parsed.get("summary", f"Delivery verification logged ({delivered_kg} kg delivered)."),
    }

