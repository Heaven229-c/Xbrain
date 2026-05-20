def select_tools(analysis):

    intent = analysis["intent"]

    if intent == "cost_query":
        return ["database"]

    elif intent == "latency_query":
        return ["metrics"]

    elif intent == "sla_query":
        return ["metrics", "database"]

    return ["retrieval"]