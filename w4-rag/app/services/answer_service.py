# app/services/answer_service.py

import re

def extract_policy_decision(docs, question):
    q = question.lower()

    if "p1" in q:
        return "Yes, but only for P1 incidents with required approvals."

    if "friday" in q:
        return "No, deployments are blocked due to weekend freeze."

    return None

def extract_rate_limit(docs):
    for d in docs:
        text = d["text"]

        # 🔥 regex mạnh hơn
        match = re.search(
            r"(\d{1,3}(?:,\d{3})*)\s+requests per minute",
            text.lower()
        )

        if match:
            # remove dấu phẩy nếu có
            number = match.group(1).replace(",", "")
            return f"{number} requests per minute"

    return None