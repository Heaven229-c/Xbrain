def deduplicate_docs(docs):
    seen = set()
    unique = []

    for d in docs:
        src = d["source"]

        if src not in seen:
            unique.append(d)
            seen.add(src)

    return unique


def compute_relevance_score(doc, question):

    question_words = set(question.lower().split())

    text = doc["text"].lower()

    score = 0

    for word in question_words:
        if word in text:
            score += 1

    # boost title match
    source = doc["source"].lower()

    for word in question_words:
        if word in source:
            score += 2

    return score


def select_relevant_docs(docs, question, top_n=3):

    docs = deduplicate_docs(docs)

    scored = []

    for doc in docs:

        score = compute_relevance_score(doc, question)

        scored.append((score, doc))

    scored.sort(
        key=lambda x: x[0],
        reverse=True
    )

    selected = [
        d for score, d in scored
        if score > 0
    ]

    return selected[:top_n]