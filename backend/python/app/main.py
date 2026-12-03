from datetime import datetime, timezone
from uuid import uuid4
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from app.agents.orchestrator import (
    build_orchestrator_graph,
    classify_food_with_gemini,
    coordinate_rescue_with_gemini,
    forecast_demand_with_gemini,
    verify_delivery_with_gemini,
)
from app.config import get_settings
from app.schemas.models import (
    AnalyzeDonationRequest,
    ClassifyFoodRequest,
    CoordinateRescueRequest,
    CreateJobRequest,
    ForecastDemandRequest,
    RecommendMatchesRequest,
    VerifyDeliveryRequest,
)
from app.security.auth import AuthContext, require_roles, verify_supabase_jwt
from app.services.supabase_client import get_supabase_admin, persist_agent_run

app = FastAPI(
    title="RescuePlate AI Backend",
    version="1.0.0",
    description="Vercel-native Python FastAPI Multi-Agent AI Backend for RescuePlate AI",
)

settings = get_settings()
allowed_origins = [o.strip() for o in settings.frontend_origin.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins or ["*"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.get("/health")
@app.get("/api/v1/health")
def health():
    s = get_settings()
    return {
        "status": "ok",
        "service": "rescueplate-ai-backend",
        "geminiConfigured": bool(s.gemini_api_key),
        "supabaseConfigured": bool(s.supabase_url and s.supabase_service_role_key),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/api/v1/ai/classify-food")
def classify_food(
    body: ClassifyFoodRequest,
    _auth: AuthContext = Depends(require_roles("donor", "admin")),
):
    try:
        result = classify_food_with_gemini(
            body.title, body.description, body.category, body.packagingType
        )
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/v1/ai/analyze-donation")
def analyze_donation(
    body: AnalyzeDonationRequest,
    _auth: AuthContext = Depends(require_roles("donor", "admin")),
):
    try:
        sb = get_supabase_admin()
        don_resp = sb.table("donations").select("*").eq("id", body.donationId).single().execute()
        if not don_resp.data:
            raise HTTPException(status_code=404, detail="Donation not found.")
        ngos_resp = (
            sb.table("organizations")
            .select("*, recipient_capacity(remaining_capacity_kg)")
            .eq("role", "ngo")
            .eq("verification_status", "verified")
            .execute()
        )
        graph = build_orchestrator_graph()
        out = graph.invoke(
            {
                "donation": don_resp.data,
                "verified_ngos": ngos_resp.data or [],
            }
        )
        run_record = {
            "id": str(uuid4()),
            "agent_name": "Orchestrator Agent",
            "donation_id": body.donationId,
            "trigger_reason": "API analyze-donation request",
            "output_payload": out,
            "status": (
                "awaiting_human_approval"
                if out.get("safety_status") == "REQUIRES_HUMAN_REVIEW"
                else "completed"
            ),
        }
        persist_agent_run(run_record)
        return {"run": run_record, "result": out}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/v1/ai/recommend-matches")
def recommend_matches(
    body: RecommendMatchesRequest,
    auth: AuthContext = Depends(require_roles("donor", "admin")),
):
    return analyze_donation(AnalyzeDonationRequest(donationId=body.donationId), auth)


@app.post("/api/v1/ai/forecast-demand")
def forecast_demand(
    body: ForecastDemandRequest,
    _auth: AuthContext = Depends(require_roles("admin")),
):
    try:
        sb = get_supabase_admin()
        donations = sb.table("donations").select("id, category, pickup_zone, total_quantity_kg").execute().data or []
        ngo_requests = (
            sb.table("ngo_requests")
            .select("id, zone, requested_quantity_kg, priority, status")
            .eq("status", "open")
            .execute()
            .data
            or []
        )
        result = forecast_demand_with_gemini(body.city, donations, ngo_requests)
        persist_agent_run(
            {
                "id": str(uuid4()),
                "agent_name": "Forecasting Agent",
                "trigger_reason": f"Forecast demand requested for {body.city}",
                "output_payload": result,
                "status": "completed",
            }
        )
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/v1/ai/coordinate-rescue")
def coordinate_rescue(
    body: CoordinateRescueRequest,
    _auth: AuthContext = Depends(require_roles("admin", "ngo")),
):
    try:
        sb = get_supabase_admin()
        volunteers = (
            sb.table("organizations")
            .select("id, name, zone, vehicle_type, carrying_capacity_kg")
            .eq("role", "volunteer")
            .eq("verification_status", "verified")
            .eq("is_available", True)
            .execute()
            .data
            or []
        )
        result = coordinate_rescue_with_gemini(
            body.missionId, body.pickupZone, body.deliveryZone, volunteers
        )
        persist_agent_run(
            {
                "id": str(uuid4()),
                "agent_name": "Logistics Agent",
                "mission_id": body.missionId,
                "trigger_reason": "API coordinate-rescue request",
                "output_payload": result,
                "status": "completed",
            }
        )
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/v1/ai/verify-delivery")
def verify_delivery(
    body: VerifyDeliveryRequest,
    _auth: AuthContext = Depends(require_roles("ngo", "volunteer", "admin")),
):
    try:
        sb = get_supabase_admin()
        mission_resp = sb.table("rescue_missions").select("*").eq("id", body.missionId).single().execute()
        mission = mission_resp.data
        if not mission:
            raise HTTPException(status_code=404, detail="Mission not found.")
        result = verify_delivery_with_gemini(mission, body.deliveredKg, body.evidenceNotes)
        persist_agent_run(
            {
                "id": str(uuid4()),
                "agent_name": "Verification Agent",
                "mission_id": body.missionId,
                "trigger_reason": "API verify-delivery request",
                "output_payload": result,
                "status": "completed" if result.get("verified") else "awaiting_human_approval",
            }
        )
        return result
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/api/v1/agents/runs")
def list_agent_runs(_auth: AuthContext = Depends(require_roles("admin"))):
    sb = get_supabase_admin()
    resp = sb.table("agent_runs").select("*").order("started_at", desc=True).limit(50).execute()
    return {"runs": resp.data or []}


@app.get("/api/v1/agents/runs/{run_id}")
def get_agent_run(run_id: str, _auth: AuthContext = Depends(verify_supabase_jwt)):
    sb = get_supabase_admin()
    resp = sb.table("agent_runs").select("*").eq("id", run_id).single().execute()
    if not resp.data:
        raise HTTPException(status_code=404, detail="Agent run not found.")
    return resp.data


@app.post("/api/v1/jobs")
def create_job(
    body: CreateJobRequest,
    _auth: AuthContext = Depends(require_roles("admin", "donor")),
):
    sb = get_supabase_admin()
    job = {
        "id": str(uuid4()),
        "idempotency_key": body.idempotencyKey,
        "task_type": body.taskType,
        "status": "queued",
        "payload": body.payload,
    }
    resp = sb.table("agent_tasks").insert(job).execute()
    return resp.data[0] if resp.data else job


@app.get("/api/v1/jobs/{job_id}")
def get_job(job_id: str, _auth: AuthContext = Depends(verify_supabase_jwt)):
    sb = get_supabase_admin()
    resp = sb.table("agent_tasks").select("*").eq("id", job_id).single().execute()
    if not resp.data:
        raise HTTPException(status_code=404, detail="Job not found.")
    return resp.data


@app.get("/api/metrics")
def get_metrics():
    try:
        sb = get_supabase_admin()
        donations = sb.table("donations").select("*").execute().data or []
        missions = sb.table("rescue_missions").select("*").execute().data or []
        orgs = sb.table("organizations").select("*").execute().data or []
        
        reported_kg = sum(float(d.get("total_quantity_kg", 0)) for d in donations if not d.get("is_draft"))
        delivered_missions = [m for m in missions if m.get("status") in ("DELIVERED", "VERIFIED")]
        delivered_kg = sum(float(m.get("delivered_kg", 0)) for m in delivered_missions)
        verified_missions = [m for m in missions if m.get("status") == "VERIFIED"]
        verified_kg = sum(float(m.get("delivered_kg", 0)) for m in verified_missions)
        
        return {
            "reportedKg": round(reported_kg, 1),
            "acceptedKg": round(sum(float(m.get("allocated_kg", 0)) for m in missions if m.get("status") not in ("CANCELLED", "FAILED")), 1),
            "collectedKg": round(sum(float(m.get("collected_kg", 0)) for m in missions), 1),
            "deliveredKg": round(delivered_kg, 1),
            "verifiedKg": round(verified_kg, 1),
            "completedDeliveries": len(delivered_missions),
            "verifiedMissions": len(verified_missions),
            "failedOrCancelledMissions": len([m for m in missions if m.get("status") in ("FAILED", "CANCELLED")]),
            "activeDonors": len([o for o in orgs if o.get("role") == "donor" and o.get("verification_status") == "verified"]),
            "verifiedNgos": len([o for o in orgs if o.get("role") == "ngo" and o.get("verification_status") == "verified"]),
            "activeVolunteers": len([o for o in orgs if o.get("role") == "volunteer" and o.get("verification_status") == "verified"]),
            "pendingVerifications": len([o for o in orgs if o.get("verification_status") == "pending_verification"]),
            "pendingSafetyReviews": len([d for d in donations if d.get("safety_status") in ("REQUIRES_HUMAN_REVIEW", "PENDING_REVIEW")]),
            "activeMissionsCount": len([m for m in missions if m.get("status") not in ("VERIFIED", "FAILED", "CANCELLED")]),
            "citiesServed": len(set(o.get("city", "Lahore").strip().lower() for o in orgs if o.get("verification_status") == "verified")),
        }
    except Exception:
        return {
            "reportedKg": 0, "acceptedKg": 0, "collectedKg": 0, "deliveredKg": 0, "verifiedKg": 0,
            "completedDeliveries": 0, "verifiedMissions": 0, "failedOrCancelledMissions": 0,
            "activeDonors": 0, "verifiedNgos": 0, "activeVolunteers": 0, "pendingVerifications": 0,
            "pendingSafetyReviews": 0, "activeMissionsCount": 0, "citiesServed": 0
        }


@app.get("/api/auth/me")
def auth_me(auth: AuthContext = Depends(verify_supabase_jwt)):
    sb = get_supabase_admin()
    user_resp = sb.table("users").select("*").eq("id", auth.user_id).single().execute()
    user = user_resp.data or {"id": auth.user_id, "email": auth.email, "role": auth.role, "fullName": auth.email}
    org = None
    if user.get("organization_id"):
        org_resp = sb.table("organizations").select("*").eq("id", user["organization_id"]).single().execute()
        org = org_resp.data
    return {"user": user, "organization": org}


@app.get("/api/donations")
def get_donations(_auth: AuthContext = Depends(verify_supabase_jwt)):
    sb = get_supabase_admin()
    resp = sb.table("donations").select("*").order("created_at", desc=True).execute()
    return resp.data or []


@app.get("/api/matches")
def get_matches(_auth: AuthContext = Depends(verify_supabase_jwt)):
    sb = get_supabase_admin()
    resp = sb.table("matches").select("*").order("id", desc=True).execute()
    return resp.data or []


@app.get("/api/missions")
def get_missions(_auth: AuthContext = Depends(verify_supabase_jwt)):
    sb = get_supabase_admin()
    resp = sb.table("rescue_missions").select("*").order("created_at", desc=True).execute()
    return resp.data or []


@app.get("/api/notifications")
def get_notifications(_auth: AuthContext = Depends(verify_supabase_jwt)):
    sb = get_supabase_admin()
    resp = sb.table("notifications").select("*").order("created_at", desc=True).limit(30).execute()
    return resp.data or []

