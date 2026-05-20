import { rdsModels } from "../../rds/index.js";

const { SupportChat, SupportChatMessage } = rdsModels;

function serializeMessage(message) {
    const data = message.toJSON ? message.toJSON() : message;
    return {
        _id: data.id,
        sender: data.sender,
        senderName: data.senderName,
        senderRole: data.senderRole,
        text: data.text,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
    };
}

function serializeConversation(record, includeMessages = false) {
    if (!record) return null;
    const data = record.toJSON ? record.toJSON() : record;
    const serialized = { _id: data.id, ...data };
    if (includeMessages) {
        serialized.messages = (data.messages || []).map(serializeMessage);
    } else {
        delete serialized.messages;
    }
    return serialized;
}

function conversationInclude() {
    return [{ model: SupportChatMessage, as: "messages", order: [["createdAt", "ASC"]] }];
}

export async function getMyConversation(req, res) {
    try {
        const customerId = req.userId;
        if (!customerId) return res.status(401).json({ success: false, message: "Not authenticated", error: true });

        const chat = await SupportChat.findOne({
            where: { customerId },
            include: conversationInclude(),
            order: [["lastMessageAt", "DESC"]],
        });
        if (!chat) return res.json({ success: true, data: null, error: false });

        const daysLeft = Math.ceil((new Date(chat.expiresAt) - Date.now()) / (1000 * 60 * 60 * 24));
        return res.json({
            success: true,
            error: false,
            data: {
                conversationId: chat.conversationId,
                status: chat.status,
                requestStatus: chat.requestStatus,
                assignedWaiterName: chat.assignedWaiterName,
                lastMessageAt: chat.lastMessageAt,
                expiresAt: chat.expiresAt,
                daysLeft: Math.max(0, daysLeft),
                messages: (chat.messages || []).map(serializeMessage),
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message, error: true });
    }
}

export async function getConversations(req, res) {
    try {
        const conversations = await SupportChat.findAll({ order: [["lastMessageAt", "DESC"]] });
        return res.json({ success: true, data: conversations.map((row) => serializeConversation(row)), error: false });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message, error: true });
    }
}

export async function getConversationById(req, res) {
    try {
        const chat = await SupportChat.findOne({
            where: { conversationId: req.params.id },
            include: conversationInclude(),
        });
        if (!chat) return res.status(404).json({ success: false, message: "Conversation not found", error: true });
        return res.json({ success: true, data: serializeConversation(chat, true), error: false });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message, error: true });
    }
}

export async function closeConversation(req, res) {
    try {
        const closedExpiresAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
        const chat = await SupportChat.findOne({ where: { conversationId: req.params.id } });
        if (!chat) return res.status(404).json({ success: false, message: "Conversation not found", error: true });
        await chat.update({ status: "closed", requestStatus: "closed", expiresAt: closedExpiresAt });
        return res.json({ success: true, data: serializeConversation(chat), error: false });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message, error: true });
    }
}

export async function markAsRead(req, res) {
    try {
        await SupportChat.update({ unreadByWaiter: 0 }, { where: { conversationId: req.params.id } });
        return res.json({ success: true, error: false });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message, error: true });
    }
}
