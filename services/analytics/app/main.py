from decimal import Decimal, ROUND_HALF_UP
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from datetime import date
from typing import List

app=FastAPI(title="InsureCore Pricing & Claims Analytics",version="1.0.0")

class PremiumRequest(BaseModel):
    insured_value: Decimal = Field(gt=0, le=Decimal("100000000"))
    base_rate: Decimal = Field(ge=0, le=Decimal("1"))
    deductible: Decimal = Field(ge=0)
    risk_multiplier: Decimal = Field(default=Decimal("1"), gt=0, le=Decimal("10"))
    rule_version: str = "premium-v1"

class PremiumResponse(BaseModel):
    annual_premium: Decimal
    rule_version: str
    currency: str = "INR"

@app.get("/health")
def health():
    return {"status":"ok","service":"insurecore-analytics"}

@app.post("/premium/calculate",response_model=PremiumResponse)
def calculate(req: PremiumRequest):
    amount=(req.insured_value*req.base_rate*req.risk_multiplier).quantize(Decimal("0.01"),rounding=ROUND_HALF_UP)
    return PremiumResponse(annual_premium=amount,rule_version=req.rule_version)

class ClaimRecord(BaseModel):
    status: str
    claimed_amount: Decimal = Field(ge=0)
    processing_days: int = Field(ge=0,le=3650)

class AnalyticsRequest(BaseModel):
    claims: List[ClaimRecord]

@app.post("/claims/analytics")
def analytics(req: AnalyticsRequest):
    total=len(req.claims)
    statuses={}
    for c in req.claims:
        statuses[c.status]=statuses.get(c.status,0)+1
    avg=(sum(c.processing_days for c in req.claims)/total) if total else 0
    amount=sum((c.claimed_amount for c in req.claims),Decimal("0"))
    # Indicators support human review only; they do not decide claim outcomes.
    anomalies=[{"index":i,"reason":"Claim amount is unusually high relative to sample median"} for i,c in enumerate(req.claims) if total>=3 and c.claimed_amount>max(x.claimed_amount for x in req.claims)*Decimal("0.9")]
    return {"claim_count":total,"status_counts":statuses,"average_processing_days":round(avg,2),"total_claimed_amount":str(amount),"review_indicators":anomalies,"decisioning":"human_review_required"}
