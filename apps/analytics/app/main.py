from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from typing import Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field

app = FastAPI(title="InsureCore Analytics and Rating", version="1.0.0")


class PremiumRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_code: Literal["AUTO-PLUS", "HOME-SAFE", "TRAVEL-COVER"]
    age: int = Field(ge=18, le=100)
    coverage: Decimal = Field(gt=0)
    effective_date: date


class PremiumResponse(BaseModel):
    premium: Decimal
    deductible: Decimal
    coverage_limit: Decimal
    rules_version: str


class ClaimsSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")
    claim_count: int = Field(ge=0)
    settled_count: int = Field(ge=0)
    average_processing_days: float = Field(ge=0)
    total_requested: Decimal = Field(ge=0)


PRODUCTS = {
    "AUTO-PLUS": {"base": Decimal("120"), "deductible": Decimal("500"), "limit": Decimal("50000")},
    "HOME-SAFE": {"base": Decimal("95"), "deductible": Decimal("750"), "limit": Decimal("250000")},
    "TRAVEL-COVER": {"base": Decimal("45"), "deductible": Decimal("100"), "limit": Decimal("10000")},
}


@app.get("/health")
def health():
    return {"status": "ok", "service": "insurecore-analytics"}


@app.post("/v1/rating/premium", response_model=PremiumResponse)
def calculate_premium(request: PremiumRequest):
    product = PRODUCTS[request.product_code]
    if request.coverage > product["limit"]:
        raise HTTPException(status_code=422, detail="Coverage exceeds product limit")
    age_factor = Decimal("25") if request.age > 60 else Decimal("0")
    premium = (product["base"] + request.coverage * Decimal("0.003") + age_factor).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    return PremiumResponse(
        premium=premium,
        deductible=product["deductible"],
        coverage_limit=product["limit"],
        rules_version="premium-v1",
    )


@app.post("/v1/analytics/claims")
def claims_analytics(snapshot: ClaimsSnapshot):
    anomaly = snapshot.average_processing_days > 30 or (
        snapshot.settled_count > 0 and snapshot.claim_count / snapshot.settled_count > 10
    )
    return {
        "claim_volume": snapshot.claim_count,
        "settled_volume": snapshot.settled_count,
        "average_processing_days": snapshot.average_processing_days,
        "anomaly_indicator": anomaly,
        "risk": "HIGH" if anomaly else "NORMAL",
        "disclaimer": "Decision support only; no automatic underwriting decision.",
    }
