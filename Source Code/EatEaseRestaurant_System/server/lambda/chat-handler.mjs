import {
    BedrockRuntimeClient,
    InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";

const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "ap-southeast-1";
const modelId = process.env.MODEL_ID;
const modelProvider = (process.env.MODEL_PROVIDER || inferProvider(modelId)).toLowerCase();
const client = new BedrockRuntimeClient({ region });

class ForcedW5DlqError extends Error {
    constructor() {
        super("Forced W5 DLQ test error");
        this.name = "ForcedW5DlqError";
    }
}

export const handler = async (event) => {
    if (isOptionsRequest(event)) return json(204, {});

    try {
        if (!modelId) {
            return json(500, {
                success: false,
                error: true,
                message: "MODEL_ID is not configured",
            });
        }

        const body = parseBody(event);
        const message = String(body.message || "").trim();

        if (!message) {
            return json(400, {
                success: false,
                error: true,
                message: "message is required",
            });
        }

        if (message === "__force_error__") {
            throw new ForcedW5DlqError();
        }

        const prompt = buildPrompt(message, body.history);
        const command = new InvokeModelCommand({
            modelId,
            contentType: "application/json",
            accept: "application/json",
            body: JSON.stringify(buildModelPayload(prompt)),
        });

        const response = await client.send(command);
        const raw = new TextDecoder().decode(response.body);
        const parsed = JSON.parse(raw);
        const reply = extractText(parsed);

        return json(200, {
            success: true,
            error: false,
            message: "OK",
            data: { reply },
            answer: reply,
            modelId,
        });
    } catch (error) {
        console.error("chat handler failed", {
            name: error.name,
            message: error.message,
            stack: error.stack,
        });

        // Async Lambda failure destinations/DLQs only receive records for
        // unhandled failed invocations. Re-throw the forced demo error.
        if (error instanceof ForcedW5DlqError) throw error;

        return json(500, {
            success: false,
            error: true,
            message: "Chat service failed. Please try again later.",
        });
    }
};

function parseBody(event) {
    if (!event) return {};
    if (event.body == null) return event;
    if (typeof event.body === "object") return event.body;

    const raw = event.isBase64Encoded
        ? Buffer.from(event.body, "base64").toString("utf8")
        : event.body;

    return raw ? JSON.parse(raw) : {};
}

function buildPrompt(message, history = []) {
    const historyLines = Array.isArray(history)
        ? history
              .slice(-8)
              .map((item) => `${item.role === "user" ? "Customer" : "Assistant"}: ${item.text || ""}`)
              .join("\n")
        : "";

    return [
        "You are the AI assistant for EatEase Restaurant.",
        "Answer in Vietnamese. Keep replies concise, friendly, and grounded in the restaurant domain.",
        "Help with menu suggestions, booking, table ordering, vouchers, payment guidance, and staff escalation.",
        "Do not invent exact menu prices or unavailable dishes unless the user provided them.",
        historyLines ? `Recent conversation:\n${historyLines}` : "",
        `Customer message: ${message}`,
    ]
        .filter(Boolean)
        .join("\n\n");
}

function buildModelPayload(prompt) {
    if (modelProvider === "anthropic" || modelId?.includes("anthropic.")) {
        return {
            anthropic_version: "bedrock-2023-05-31",
            max_tokens: Number(process.env.MAX_TOKENS || 700),
            temperature: Number(process.env.TEMPERATURE || 0.4),
            messages: [
                {
                    role: "user",
                    content: [{ type: "text", text: prompt }],
                },
            ],
        };
    }

    if (modelProvider === "nova" || modelId?.includes("amazon.nova-")) {
        return {
            messages: [
                {
                    role: "user",
                    content: [{ text: prompt }],
                },
            ],
            inferenceConfig: {
                maxTokens: Number(process.env.MAX_TOKENS || 700),
                temperature: Number(process.env.TEMPERATURE || 0.4),
                topP: Number(process.env.TOP_P || 0.9),
            },
        };
    }

    return {
        inputText: prompt,
        textGenerationConfig: {
            maxTokenCount: Number(process.env.MAX_TOKENS || 700),
            temperature: Number(process.env.TEMPERATURE || 0.4),
            topP: Number(process.env.TOP_P || 0.9),
        },
    };
}

function extractText(parsed) {
    if (typeof parsed?.outputText === "string") return parsed.outputText;
    if (typeof parsed?.results?.[0]?.outputText === "string") return parsed.results[0].outputText;

    if (Array.isArray(parsed?.content)) {
        return parsed.content
            .map((item) => item.text)
            .filter(Boolean)
            .join("\n")
            .trim();
    }

    if (Array.isArray(parsed?.output?.message?.content)) {
        return parsed.output.message.content
            .map((item) => item.text)
            .filter(Boolean)
            .join("\n")
            .trim();
    }

    return JSON.stringify(parsed);
}

function inferProvider(id = "") {
    if (id.includes("anthropic.")) return "anthropic";
    if (id.includes("amazon.nova-")) return "nova";
    return "titan";
}

function isOptionsRequest(event) {
    return (
        event?.requestContext?.http?.method === "OPTIONS" ||
        event?.httpMethod === "OPTIONS"
    );
}

function json(statusCode, body) {
    return {
        statusCode,
        headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": process.env.CORS_ALLOW_ORIGIN || "*",
            "Access-Control-Allow-Headers": "Content-Type,X-API-Key,Authorization",
            "Access-Control-Allow-Methods": "OPTIONS,POST",
        },
        body: statusCode === 204 ? "" : JSON.stringify(body),
    };
}
