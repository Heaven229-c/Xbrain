import { Op } from "sequelize";
import { rdsModels } from "../../rds/index.js";

const { TableOrder, User, Voucher } = rdsModels;

function serialize(order) {
    const data = order.toJSON();
    return {
        _id: data.id,
        ...data,
        userId: data.user ? { _id: data.user.id, ...data.user } : data.userId,
        voucherId: data.voucher ? { _id: data.voucher.id, ...data.voucher } : data.voucherId,
    };
}

export async function getAllOrders(request, response) {
    try {
        if (!["ADMIN", "WAITER", "CASHIER"].includes(request.user?.role)) {
            return response.status(403).json({ message: "Báº¡n khÃ´ng cÃ³ quyá»n truy cáº­p", error: true, success: false });
        }

        const { status, startDate, endDate } = request.query;
        const where = {};
        if (status) {
            if (status === "ÄÃ£ thanh toÃ¡n") where.paymentStatus = { [Op.in]: ["paid", "ÄÃ£ thanh toÃ¡n"] };
            else if (status === "Chá» xá»­ lÃ½") where.paymentStatus = { [Op.in]: ["pending", "Chá» xá»­ lÃ½"] };
            else if (status === "ÄÃ£ hoÃ n tiá»n") where.paymentStatus = { [Op.in]: ["refunded", "ÄÃ£ hoÃ n tiá»n"] };
            else if (status === "ÄÃ£ há»§y") where[Op.or] = [{ paymentStatus: { [Op.in]: ["cancelled", "ÄÃ£ há»§y"] } }, { status: "cancelled" }];
            else where.paymentStatus = status;
        }
        if (startDate || endDate) {
            where.createdAt = {};
            if (startDate) where.createdAt[Op.gte] = new Date(startDate);
            if (endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                where.createdAt[Op.lte] = end;
            }
        }

        const orders = await TableOrder.findAll({
            where,
            include: [
                { model: User, as: "user", attributes: ["id", "name", "mobile", "email"], required: false },
                { model: Voucher, as: "voucher", attributes: ["id", "code", "name", "discountType", "discountValue"], required: false },
            ],
            order: [["createdAt", "DESC"]],
        });
        return response.status(200).json({ message: "Láº¥y danh sÃ¡ch Ä‘Æ¡n hÃ ng thÃ nh cÃ´ng", error: false, success: true, data: orders.map(serialize) });
    } catch (error) {
        return response.status(500).json({ message: error.message || "Lá»—i khi láº¥y danh sÃ¡ch Ä‘Æ¡n hÃ ng", error: true, success: false });
    }
}

export async function updateOrderStatus(request, response) {
    try {
        if (!["ADMIN", "WAITER", "CASHIER"].includes(request.user?.role)) {
            return response.status(403).json({ message: "Báº¡n khÃ´ng cÃ³ quyá»n cáº­p nháº­t tráº¡ng thÃ¡i Ä‘Æ¡n hÃ ng", error: true, success: false });
        }
        const { orderId } = request.params;
        const { status } = request.body;
        const order = await TableOrder.findByPk(orderId);
        if (!order) return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y Ä‘Æ¡n hÃ ng", error: true, success: false });

        if (status === "paid" || status === "ÄÃ£ thanh toÃ¡n") await order.update({ paymentStatus: "paid", paidAt: new Date(), status: "paid" });
        else if (status === "cancelled" || status === "ÄÃ£ há»§y") await order.update({ status: "cancelled", paymentStatus: "ÄÃ£ há»§y" });
        else await order.update({ paymentStatus: status });

        return response.status(200).json({ message: "Cáº­p nháº­t tráº¡ng thÃ¡i Ä‘Æ¡n hÃ ng thÃ nh cÃ´ng", error: false, success: true, data: serialize(order) });
    } catch (error) {
        return response.status(500).json({ message: error.message || "Lá»—i khi cáº­p nháº­t tráº¡ng thÃ¡i Ä‘Æ¡n hÃ ng", error: true, success: false });
    }
}
