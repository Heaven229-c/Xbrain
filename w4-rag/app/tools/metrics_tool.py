from app.clients.monitoring_client import get_metrics


def get_current_latency(service_name):

    data = get_metrics(service_name)

    return data["latency_p99_ms"]