# app/services/metadata_service.py

from app.utils.metadata_parser import extract_yaml_header


def normalize_metadata(doc):
    text = doc.get("text", "")

    parsed_meta = extract_yaml_header(text)

    status = str(parsed_meta.get("status", "")).lower()

    doc["normalized_metadata"] = {
    "status": status,
    "is_active": status in ["current", "active"],
    "superseded_by": parsed_meta.get("superseded_by")
    }

    return doc


def normalize_documents(docs):
    return [normalize_metadata(d) for d in docs]