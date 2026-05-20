# app/services/reasoning_service.py

def build_reasoning_context(docs):
    """
    Chuẩn hóa context cho LLM để nó hiểu từng doc
    """

    context_blocks = []

    for d in docs:
        source = d["source"].split("/")[-1]
        text = d["text"]

        context_blocks.append(
            f"[SOURCE: {source}]\n{text}"
        )

    return "\n\n".join(context_blocks)

def compare_latency_vs_sla(
    current_latency,
    sla_target
):

    if current_latency <= sla_target:
        return "within SLA"

    return "violating SLA"