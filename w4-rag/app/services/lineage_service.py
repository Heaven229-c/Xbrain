# app/services/lineage_service.py

def resolve_lineage(docs):
    """
    Nếu doc bị superseded, bỏ nó
    """
    resolved = []

    for d in docs:
        meta = d.get("normalized_metadata", {})

        # nếu có superseded_by → bỏ
        if meta.get("superseded_by"):
            continue

        resolved.append(d)

    return resolved