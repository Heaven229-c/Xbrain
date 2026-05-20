# app/services/llm_service.py

import json
from app.clients.bedrock_runtime_client import get_bedrock_runtime_client
from app.config import MODEL_ID, MAX_TOKENS


def call_llm(prompt: str) -> str:
    client = get_bedrock_runtime_client()

    body = {
        "anthropic_version": "bedrock-2023-05-31",
        "max_tokens": MAX_TOKENS,
        "messages": [
            {
                "role": "user",
                "content": prompt
            }
        ]
    }

    response = client.invoke_model(
        modelId=MODEL_ID,
        body=json.dumps(body),
        contentType="application/json",
        accept="application/json"
    )

    result = json.loads(response["body"].read())

    return result["content"][0]["text"]