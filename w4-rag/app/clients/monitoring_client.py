import requests

BASE_URL = "http://localhost:8000"


def get_service_metrics(service_name: str):
    response = requests.get(
        f"{BASE_URL}/metrics/{service_name}"
    )

    return response.json()