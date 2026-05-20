# app/clients/bedrock_agent_client.py

import boto3
from app.config import REGION

def get_bedrock_agent_client():
    return boto3.client(
        "bedrock-agent-runtime",
        region_name=REGION
    )