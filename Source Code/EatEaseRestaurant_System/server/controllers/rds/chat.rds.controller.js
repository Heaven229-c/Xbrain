export async function chatController(req, res) {
    return res.status(501).json({
        success: false,
        error: true,
        message: "RDS AI chat needs a tested Gemini configuration and RDS menu/order context before production enablement.",
    });
}
