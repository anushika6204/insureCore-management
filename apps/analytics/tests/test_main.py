from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_premium_success():
    response = client.post("/v1/rating/premium", json={
        "product_code": "AUTO-PLUS",
        "age": 40,
        "coverage": "10000",
        "effective_date": "2026-12-01",
    })
    assert response.status_code == 200
    assert response.json()["premium"] == "150.00"


def test_premium_coverage_failure():
    response = client.post("/v1/rating/premium", json={
        "product_code": "AUTO-PLUS",
        "age": 40,
        "coverage": "60000",
        "effective_date": "2026-12-01",
    })
    assert response.status_code == 422


def test_anomaly_is_decision_support():
    response = client.post("/v1/analytics/claims", json={
        "claim_count": 100,
        "settled_count": 5,
        "average_processing_days": 35,
        "total_requested": "500000",
    })
    assert response.status_code == 200
    assert response.json()["risk"] == "HIGH"
    assert "no automatic" in response.json()["disclaimer"]
