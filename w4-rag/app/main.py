from app.retrievers.vector_retriever import VectorRetriever
from app.services.prompt_service import build_reasoning_prompt
from app.services.llm_service import call_llm

from app.services.metadata_service import normalize_documents
from app.services.filtering_service import filter_documents
from app.services.lineage_service import resolve_lineage
from app.services.selection_service import select_relevant_docs

from app.services.answer_service import extract_rate_limit
from app.services.answer_service import extract_policy_decision  # 🔥 NEW

from app.services.reasoning_service import build_reasoning_context


def run_pipeline(question: str):
    retriever = VectorRetriever()

    # =========================
    # 1. RETRIEVE
    # =========================
    docs = retriever.retrieve(question)

    print("\n[Retrieved Docs]")
    for d in docs:
        print("-", d["source"])

    # =========================
    # 2. NORMALIZE
    # =========================
    docs = normalize_documents(docs)

    # =========================
    # 3. FILTER
    # =========================
    docs = filter_documents(docs)

    # =========================
    # 4. LINEAGE RESOLUTION
    # =========================
    docs = resolve_lineage(docs)

    # =========================
    # 5. SELECTION (L3 intent-aware)
    # =========================
    docs = select_relevant_docs(docs, question)

    print("\n[Selected Docs]")
    for d in docs:
        print("-", d["source"])

    # =========================
    # 6. DETERMINISTIC ANSWERS
    # =========================

    # 🔥 L2: extract fact (rate limit)
    extracted = extract_rate_limit(docs)
    if extracted:
        print("\n=== FINAL OUTPUT ===")
        print(extracted)
        return

    # 🔥 L3: policy decision (bypass / deploy rules)
    policy_answer = extract_policy_decision(docs, question)
    if policy_answer:
        print("\n=== FINAL OUTPUT ===")
        print(policy_answer)
        return

    # =========================
    # 7. LLM FALLBACK (reasoning)
    # =========================
    context = build_reasoning_context(docs)
    prompt = build_reasoning_prompt(context, question)

    answer = call_llm(prompt)

    print("\n=== FINAL OUTPUT ===")
    print(answer.strip())


def main():
    print("🔥 GeekBrain RAG System (L2 + L3)")
    print("Type 'exit' to quit.\n")
    
    while True:
        question = input("👉 Enter your question: ").strip()

        if question.lower() in ["exit", "quit"]:
            print("Bye 👋")
            break

        if not question:
            print("⚠️ Please enter a question.\n")
            continue

        try:
            run_pipeline(question)
        except Exception as e:
            print(f"❌ Error: {e}")

        print("\n" + "=" * 50 + "\n")
    

if __name__ == "__main__":
    main()