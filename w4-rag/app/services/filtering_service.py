# app/services/filtering_service.py

def filter_documents(docs):
    filtered = []

    print("\n[Filtering Debug]")

    for d in docs:
        meta = d.get("normalized_metadata", {})
        status = meta.get("status", "")

        print(d["source"], "→", meta)

        # ❌ Rule 1: loại archived
        if status == "archived":
            print("❌ Removed (archived)")
            continue

        # ❌ Rule 2: loại deprecated (nếu có)
        if status == "deprecated":
            print("❌ Removed (deprecated)")
            continue

        # ⚠️ Rule 3: nếu có superseded_by → bỏ luôn
        if meta.get("superseded_by"):
            print("❌ Removed (superseded)")
            continue

        # ⚠️ Rule 4: nếu status không rõ → vẫn giữ (để selection xử lý)
        if status == "":
            print("⚠️ Kept (unknown status)")

        filtered.append(d)

    return filtered