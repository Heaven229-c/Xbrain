# app/retrievers/vector_retriever.py

from app.retrievers.base_retriever import BaseRetriever
from app.clients.bedrock_agent_client import get_bedrock_agent_client
from app.config import KNOWLEDGE_BASE_ID, TOP_K


class VectorRetriever(BaseRetriever):

    def __init__(self):
        self.client = get_bedrock_agent_client()

    def retrieve(self, question: str):
        response = self.client.retrieve(
            knowledgeBaseId=KNOWLEDGE_BASE_ID,
            retrievalQuery={"text": question},
            retrievalConfiguration={
                "vectorSearchConfiguration": {
                    "numberOfResults": TOP_K
                }
            }
        )

        results = response.get("retrievalResults", [])

        docs = []
        for r in results:
            docs.append({
                "text": r.get("content", {}).get("text", ""),
                "metadata": r.get("metadata", {}),
                "source": r["location"]["s3Location"]["uri"]
            })

        return docs