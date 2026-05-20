import { rdsModels } from "../../rds/index.js";
import { generateTableQRCode } from "../../utils/qrCodeGenerator.js";

const { RestaurantTable } = rdsModels;

export async function generateQRCodeController(request, response) {
    try {
        const { _id } = request.body;

        if (!_id) {
            return response.status(400).json({ message: "Vui lÃ²ng cung cáº¥p ID bÃ n", error: true, success: false });
        }

        const table = await RestaurantTable.findByPk(_id);
        if (!table) {
            return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y bÃ n", error: true, success: false });
        }

        if (!table.tableAccountId) {
            return response.status(400).json({
                message: "BÃ n chÆ°a cÃ³ tÃ i khoáº£n. Vui lÃ²ng táº¡o tÃ i khoáº£n trÆ°á»›c.",
                error: true,
                success: false,
            });
        }

        const { token, qrCodeImage } = await generateTableQRCode(table.id, table.tableNumber);
        await table.update({ qrCodeToken: token, qrCode: qrCodeImage });

        return response.status(200).json({
            message: "Táº¡o QR code thÃ nh cÃ´ng",
            data: {
                qrCode: qrCodeImage,
                tableNumber: table.tableNumber,
            },
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function getQRCodeController(request, response) {
    try {
        const { id } = request.params;
        const table = await RestaurantTable.findByPk(id);

        if (!table) {
            return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y bÃ n", error: true, success: false });
        }

        if (!table.qrCode) {
            return response.status(404).json({ message: "BÃ n chÆ°a cÃ³ QR code", error: true, success: false });
        }

        return response.status(200).json({
            message: "Láº¥y QR code thÃ nh cÃ´ng",
            data: {
                qrCode: table.qrCode,
                tableNumber: table.tableNumber,
                tableId: table.id,
            },
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}
