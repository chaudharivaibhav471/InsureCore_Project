from fastapi.testclient import TestClient
from app.main import app
client=TestClient(app)
def test_health():
    assert client.get("/health").json()["status"]=="ok"
def test_premium_decimal():
    r=client.post("/premium/calculate",json={"insured_value":"100000","base_rate":"0.02","deductible":"1000"})
    assert r.status_code==200
    assert r.json()["annual_premium"]=="2000.00"
def test_negative_value_rejected():
    r=client.post("/premium/calculate",json={"insured_value":"-1","base_rate":"0.02","deductible":"0"})
    assert r.status_code==422
def test_analytics_never_auto_decides():
    r=client.post("/claims/analytics",json={"claims":[{"status":"submitted","claimed_amount":"1000","processing_days":4}]})
    assert r.status_code==200
    assert r.json()["decisioning"]=="human_review_required"
