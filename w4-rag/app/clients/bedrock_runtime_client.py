# app/clients/bedrock_runtime_client.py

import boto3
from app.config import REGION

def get_bedrock_runtime_client():
    return boto3.client(
        "bedrock-runtime",
        region_name=REGION
    )