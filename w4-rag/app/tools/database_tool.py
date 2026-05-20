from app.clients.db_client import get_connection


def get_quarter_cost(service_name, quarter):

    quarter_map = {
        "Q1 2026": ["2026-01", "2026-02", "2026-03"]
    }

    months = quarter_map.get(quarter)

    conn = get_connection()

    cursor = conn.cursor()

    query = """
    SELECT SUM(total_cost)
    FROM monthly_costs
    WHERE service = ?
    AND month IN (?, ?, ?)
    """

    cursor.execute(
        query,
        (service_name, *months)
    )

    result = cursor.fetchone()

    conn.close()

    return result[0]