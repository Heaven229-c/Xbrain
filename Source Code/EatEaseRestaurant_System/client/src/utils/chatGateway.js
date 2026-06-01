import axios from 'axios';
import SummaryApi from '../common/SummaryApi';
import Axios from './Axios';

const CHAT_TIMEOUT_MS = Number(import.meta.env.VITE_CHAT_TIMEOUT_MS || 30000);

function getReply(payload) {
    return (
        payload?.data?.reply ||
        payload?.data?.answer ||
        payload?.reply ||
        payload?.answer ||
        payload?.message
    );
}

export async function sendChatMessage({ message, history }) {
    const chatApiUrl = import.meta.env.VITE_CHAT_API_URL?.trim();

    if (chatApiUrl) {
        const headers = { 'Content-Type': 'application/json' };
        const apiKey = import.meta.env.VITE_CHAT_API_KEY?.trim();
        if (apiKey) headers['X-API-Key'] = apiKey;

        const response = await axios.post(
            chatApiUrl,
            { message, history },
            { headers, timeout: CHAT_TIMEOUT_MS }
        );

        const reply = getReply(response.data);
        if (!reply) throw new Error('Chat API did not return a reply');
        return reply;
    }

    const response = await Axios({
        ...SummaryApi.chat_message,
        data: { message, history },
    });

    if (!response.data?.success) {
        throw new Error(response.data?.message || 'Chat request failed');
    }

    const reply = getReply(response.data);
    if (!reply) throw new Error('Backend chat did not return a reply');
    return reply;
}
