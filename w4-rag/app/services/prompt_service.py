def build_reasoning_prompt(context, question):
    return f"""
You are an expert system answering questions about GeekBrain.

Instructions:
- Use ONLY the provided context
- PRIORITIZE policy documents
- DO NOT infer rules from postmortems
- Answer in ONE concise sentence
- DO NOT list steps unless explicitly asked

Context:
{context}

Question:
{question}
"""