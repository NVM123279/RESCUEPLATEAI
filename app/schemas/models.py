from typing import List, Optional
from pydantic import BaseModel, Field


class ClassifyFoodRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: str = ""
    category: str = "Other"
    packagingType: str = "Not specified"
    photoDataUrl: Optional[str] = None


class ClassifyFoodResponse(BaseModel):
    standardizedCategory: str
    missingInformation: List[str]
    allergenWarnings: List[str]
    summary: str
    latencyMs: int


class AnalyzeDonationRequest(BaseModel):
    donationId: str


class RecommendMatchesRequest(BaseModel):
    donationId: str
    availableKg: float = Field(..., gt=0)
    pickupZone: str
    storageCondition: str


class ForecastDemandRequest(BaseModel):
    city: str = "Lahore"


class CoordinateRescueRequest(BaseModel):
    missionId: str
    pickupZone: str
    deliveryZone: str


class VerifyDeliveryRequest(BaseModel):
    missionId: str
    deliveredKg: float = Field(..., gt=0)
    evidenceNotes: str = ""


class CreateJobRequest(BaseModel):
    taskType: str
    idempotencyKey: str
    payload: dict = Field(default_factory=dict)
