import { Op } from "sequelize";
import { rdsModels, sequelize } from "../../rds/index.js";

const {
    LoyaltyTransaction,
    Payment,
    Product,
    TableOrder,
    TableOrderItem,
    User,
    Voucher,
} = rdsModels;

function orderIncludes() {
    return [
        { model: TableOrderItem, as: "items", include: [{ model: Product, as: "product", attributes: ["id", "name", "image"], required: false }] },
        { model: Voucher, as: "voucher", attributes: ["id", "code", "name", "discountType", "discountValue"], required: false },
        { model: User, as: "user", attributes: ["id", "name", "email", "mobile"], required: false },
    ];
}

function serializeOrder(record) {
    if (!record) return null;
    const order = record.toJSON ? record.toJSON() : record;
    order._id = order.id;
    order.items = (order.items || []).map((item) => ({
        _id: item.id,
        ...item,
        productId: item.product ? { _id: item.product.id, ...item.product } : item.productId,
    }));
    order.userId = order.user ? { _id: order.user.id, ...order.user } : order.userId;
    order.voucherId = order.voucher ? { _id: order.voucher.id, ...order.voucher } : order.voucherId;
    delete order.user;
    delete order.voucher;
    return order;
}

async function getCurrentOrderForUser(user) {
    if (!user?.linkedTableId) return null;
    return TableOrder.findOne({
        where: {
            tableId: user.linkedTableId,
            status: { [Op.in]: ["active", "pending_payment"] },
        },
        include: orderIncludes(),
        order: [["updatedAt", "DESC"]],
    });
}

async function processLoyaltyPoints(userId, totalAmount, orderId, transaction) {
    if (!userId) return 0;
    const user = await User.findByPk(userId, { transaction });
    if (!user || user.role !== "CUSTOMER") return 0;

    const multiplier = Number(user.tierPointsMultiplier || 1);
    const earnedPoints = Math.floor(Math.floor(Number(totalAmount || 0) / 10000) * multiplier);
    if (earnedPoints <= 0) return 0;

    const rewardsPoint = Number(user.rewardsPoint || 0) + earnedPoints;
    const tierPoints = Number(user.tierPoints || 0) + earnedPoints;
    let tierLevel = "bronze";
    let tierPointsMultiplier = 1.0;
    if (tierPoints >= 4000) {
        tierLevel = "diamond";
        tierPointsMultiplier = 2.0;
    } else if (tierPoints >= 1500) {
        tierLevel = "gold";
        tierPointsMultiplier = 1.5;
    } else if (tierPoints >= 300) {
        tierLevel = "silver";
        tierPointsMultiplier = 1.2;
    }

    await user.update({ rewardsPoint, tierPoints, tierLevel, tierPointsMultiplier }, { transaction });
    await LoyaltyTransaction.create({
        userId,
        orderId,
        pointsChange: earnedPoints,
        type: "earn",
        balanceAfter: rewardsPoint,
        description: `TÃ­ch Ä‘iá»ƒm tá»« Ä‘Æ¡n hÃ ng (Háº¡ng ${tierLevel}, x${multiplier})`,
    }, { transaction });

    return earnedPoints;
}

export async function addItemsToTableOrder(request, response) {
    try {
        const user = request.user;
        const { items, tableNumber } = request.body;

        if (!items || items.length === 0) {
            return response.status(400).json({ message: "Vui lÃ²ng chá»n mÃ³n", error: true, success: false });
        }
        if (!user || !["TABLE", "CUSTOMER"].includes(user.role)) {
            return response.status(403).json({ message: "Báº¡n khÃ´ng cÃ³ quyá»n gá»i mÃ³n táº¡i Ä‘Ã¢y", error: true, success: false });
        }
        if (!user.linkedTableId) {
            return response.status(400).json({ message: "TÃ i khoáº£n chÆ°a Ä‘Æ°á»£c liÃªn káº¿t vá»›i bÃ n", error: true, success: false });
        }

        const order = await sequelize.transaction(async (transaction) => {
            let tableOrder = await TableOrder.findOne({
                where: { tableId: user.linkedTableId, status: { [Op.in]: ["active", "pending_payment"] } },
                transaction,
            });

            const isMember = user.role === "CUSTOMER" || (user.email && !user.email.includes("table_"));
            if (!tableOrder) {
                tableOrder = await TableOrder.create({
                    tableId: user.linkedTableId,
                    userId: isMember ? user.id || user._id : null,
                    tableNumber: tableNumber || user.email?.split("_")[1]?.split("@")[0]?.toUpperCase(),
                    subTotal: 0,
                    total: 0,
                    status: "active",
                    paymentStatus: "pending",
                }, { transaction });
            }

            let addSubtotal = 0;
            const rows = [];
            for (const item of items) {
                const qty = parseInt(item.quantity, 10);
                if (!qty || qty < 1) {
                    throw new Error("Sá»‘ lÆ°á»£ng mÃ³n Äƒn khÃ´ng há»£p lá»‡.");
                }
                const product = await Product.findByPk(item.productId, { transaction });
                if (!product || product.status !== "available") {
                    throw new Error(`"${product?.name || "MÃ³n Äƒn"}" hiá»‡n khÃ´ng kháº£ dá»¥ng.`);
                }
                addSubtotal += Number(product.price) * qty;
                rows.push({
                    tableOrderId: tableOrder.id,
                    productId: product.id,
                    name: product.name,
                    price: product.price,
                    quantity: qty,
                    note: item.note || "",
                    addedAt: new Date(),
                });
            }

            await TableOrderItem.bulkCreate(rows, { transaction });
            const subTotal = Number(tableOrder.subTotal || 0) + addSubtotal;
            await tableOrder.update({
                subTotal,
                total: Math.max(0, subTotal - Number(tableOrder.discount || 0) - Number(tableOrder.pointsDiscount || 0)),
                status: "active",
                paymentStatus: "Chá» xá»­ lÃ½",
                paymentRequest: null,
                stripeSessionId: null,
                userId: isMember ? user.id || user._id : tableOrder.userId,
            }, { transaction });

            return tableOrder;
        });

        const populated = await TableOrder.findByPk(order.id, { include: orderIncludes() });
        return response.status(200).json({ message: "ÄÃ£ thÃªm mÃ³n vÃ o Ä‘Æ¡n", error: false, success: true, data: serializeOrder(populated) });
    } catch (error) {
        return response.status(500).json({ message: error.message || "Lá»—i khi thÃªm mÃ³n", error: true, success: false });
    }
}

export async function getCurrentTableOrder(request, response) {
    try {
        const order = await getCurrentOrderForUser(request.user);
        if (!order) {
            return response.status(200).json({ message: "ChÆ°a cÃ³ mÃ³n nÃ o Ä‘Æ°á»£c gá»i", error: false, success: true, data: null });
        }
        return response.status(200).json({ message: "Láº¥y Ä‘Æ¡n hÃ ng thÃ nh cÃ´ng", error: false, success: true, data: serializeOrder(order) });
    } catch (error) {
        return response.status(500).json({ message: error.message || "Lá»—i khi láº¥y Ä‘Æ¡n hÃ ng", error: true, success: false });
    }
}

export async function checkoutTableOrder(request, response) {
    try {
        const { paymentMethod } = request.body;
        const order = await getCurrentOrderForUser(request.user);
        if (!order || order.items.length === 0) {
            return response.status(404).json({ message: "KhÃ´ng cÃ³ Ä‘Æ¡n hÃ ng nÃ o Ä‘á»ƒ thanh toÃ¡n", error: true, success: false });
        }

        if (paymentMethod === "at_counter") {
            await order.update({
                status: "pending_payment",
                paymentStatus: "Chá» thanh toÃ¡n",
                paymentRequest: "at_counter",
                checkedOutAt: new Date(),
            });
            return response.status(200).json({ message: "YÃªu cáº§u thanh toÃ¡n táº¡i quáº§y thÃ nh cÃ´ng", error: false, success: true });
        }

        if (!process.env.STRIPE_SECRET_KEY) {
            return response.status(500).json({ message: "STRIPE_SECRET_KEY is not configured", error: true, success: false });
        }
        const { default: Stripe } = await import("../../config/stripe.js");
        const line_items = order.items.map((item) => ({
            price_data: {
                currency: "vnd",
                product_data: { name: item.name, metadata: { productId: item.productId } },
                unit_amount: Math.max(0, Math.round(Number(item.price))),
            },
            quantity: item.quantity,
        }));
        const stripeSession = await Stripe.checkout.sessions.create({
            submit_type: "pay",
            mode: "payment",
            payment_method_types: ["card"],
            customer_email: request.user.email,
            metadata: { userId: request.userId, tableOrderId: order.id, orderType: "dine_in" },
            line_items,
            success_url: `${process.env.FRONTEND_URL}/table-payment-success?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${process.env.FRONTEND_URL}/table-menu`,
        });
        await order.update({
            stripeSessionId: stripeSession.id,
            status: "pending_payment",
            paymentStatus: "Chá» thanh toÃ¡n",
            paymentRequest: "online",
            checkedOutAt: new Date(),
        });
        return response.status(200).json({ success: true, data: { checkoutUrl: stripeSession.url } });
    } catch (error) {
        return response.status(500).json({ message: error.message || "Lá»—i khi thanh toÃ¡n", error: true, success: false });
    }
}

export async function cancelTableOrder(request, response) {
    try {
        const order = await getCurrentOrderForUser(request.user);
        if (!order) return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y Ä‘Æ¡n hÃ ng", error: true, success: false });
        await order.update({ status: "cancelled", paymentStatus: "ÄÃ£ há»§y" });
        return response.status(200).json({ message: "ÄÃ£ há»§y Ä‘Æ¡n hÃ ng", error: false, success: true });
    } catch (error) {
        return response.status(500).json({ message: error.message || "Lá»—i khi há»§y Ä‘Æ¡n", error: true, success: false });
    }
}

export async function getAllActiveTableOrders(request, response) {
    try {
        if (!["ADMIN", "WAITER", "CHEF", "CASHIER"].includes(request.user?.role)) {
            return response.status(403).json({ message: "KhÃ´ng cÃ³ quyá»n truy cáº­p", error: true, success: false });
        }
        const orders = await TableOrder.findAll({
            where: { [Op.or]: [{ status: "active" }, { status: "pending_payment", paymentStatus: "Chá» thanh toÃ¡n" }] },
            include: orderIncludes(),
            order: [["updatedAt", "DESC"]],
        });
        return response.status(200).json({ success: true, data: orders.map(serializeOrder) });
    } catch (error) {
        return response.status(500).json({ message: error.message, error: true, success: false });
    }
}

export async function getCashierPendingOrders(request, response) {
    try {
        if (!["ADMIN", "CASHIER"].includes(request.user?.role)) {
            return response.status(403).json({ message: "KhÃ´ng cÃ³ quyá»n truy cáº­p", error: true, success: false });
        }
        const orders = await TableOrder.findAll({
            where: { status: "pending_payment", paymentRequest: "at_counter" },
            include: orderIncludes(),
            order: [["checkedOutAt", "ASC"]],
        });
        return response.status(200).json({ success: true, data: orders.map(serializeOrder) });
    } catch (error) {
        return response.status(500).json({ message: error.message, error: true, success: false });
    }
}

export async function confirmCashierPayment(request, response) {
    try {
        if (!["ADMIN", "CASHIER"].includes(request.user?.role)) {
            return response.status(403).json({ message: "KhÃ´ng cÃ³ quyá»n thá»±c hiá»‡n", error: true, success: false });
        }
        const { tableOrderId } = request.body;
        const order = await TableOrder.findByPk(tableOrderId);
        if (!order || order.status !== "pending_payment") {
            return response.status(400).json({ message: "ÄÆ¡n hÃ ng khÃ´ng há»£p lá»‡ Ä‘á»ƒ thanh toÃ¡n", error: true, success: false });
        }
        await sequelize.transaction(async (transaction) => {
            let rewardPointsEarned = 0;
            if (order.userId && Number(order.pointsUsed || 0) > 0) {
                const user = await User.findByPk(order.userId, { transaction });
                const nextBalance = Math.max(0, Number(user.rewardsPoint || 0) - Number(order.pointsUsed || 0));
                await user.update({ rewardsPoint: nextBalance }, { transaction });
                await LoyaltyTransaction.create({
                    userId: order.userId,
                    orderId: order.id,
                    pointsChange: -Number(order.pointsUsed),
                    type: "redeem",
                    balanceAfter: nextBalance,
                    description: `Äá»•i ${order.pointsUsed} Ä‘iá»ƒm giáº£m ${Number(order.pointsDiscount || 0).toLocaleString()}Ä‘`,
                }, { transaction });
            }
            if (order.userId) rewardPointsEarned = await processLoyaltyPoints(order.userId, order.total, order.id, transaction);
            await order.update({ status: "Closed", paymentStatus: "paid", paymentMethod: "cash", paidAt: new Date(), rewardPointsEarned }, { transaction });
        });
        return response.status(200).json({ message: "Thanh toÃ¡n thÃ nh cÃ´ng", error: false, success: true });
    } catch (error) {
        return response.status(500).json({ message: error.message, error: true, success: false });
    }
}

export async function cancelTableOrderItem(request, response) {
    try {
        if (!["ADMIN", "WAITER"].includes(request.user?.role)) {
            return response.status(403).json({ message: "KhÃ´ng cÃ³ quyá»n huá»· mÃ³n", error: true, success: false });
        }
        const { orderId, itemId } = request.params;
        const item = await TableOrderItem.findOne({ where: { id: itemId, tableOrderId: orderId } });
        if (!item || item.kitchenStatus !== "pending") {
            return response.status(400).json({ message: "Chá»‰ cÃ³ thá»ƒ há»§y mÃ³n Ä‘ang chá» báº¿p", error: true, success: false });
        }
        await sequelize.transaction(async (transaction) => {
            await item.destroy({ transaction });
            const items = await TableOrderItem.findAll({ where: { tableOrderId: orderId }, transaction });
            const subTotal = items.reduce((sum, row) => sum + Number(row.price) * Number(row.quantity), 0);
            const order = await TableOrder.findByPk(orderId, { transaction });
            await order.update({ subTotal, total: Math.max(0, subTotal - Number(order.discount || 0) - Number(order.pointsDiscount || 0)) }, { transaction });
        });
        return response.status(200).json({ message: "ÄÃ£ huá»· mÃ³n thÃ nh cÃ´ng", success: true });
    } catch (error) {
        return response.status(500).json({ message: error.message, error: true, success: false });
    }
}

export async function handleStripeWebhook(request, response) {
    return response.status(501).json({ received: false, message: "RDS Stripe webhook migration requires a tested Stripe secret and replay test" });
}

export async function verifyStripeSession(request, response) {
    try {
        const { session_id } = request.query;
        const order = await TableOrder.findOne({ where: { stripeSessionId: session_id }, include: orderIncludes() });
        if (!order) return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y Ä‘Æ¡n hÃ ng" });
        return response.status(200).json({
            success: true,
            data: {
                status: order.paymentStatus === "paid" ? "paid" : "pending",
                tableNumber: order.tableNumber,
                total: order.total,
                subTotal: order.subTotal,
                discount: order.discount,
                pointsDiscount: order.pointsDiscount,
                items: serializeOrder(order).items,
            },
        });
    } catch (error) {
        return response.status(500).json({ message: error.message });
    }
}

export async function applyVoucherToTableOrder(request, response) {
    try {
        const { id } = request.params;
        const { voucherCode } = request.body;
        const order = await TableOrder.findByPk(id);
        const voucher = await Voucher.findOne({ where: { code: String(voucherCode || "").trim().toUpperCase(), isActive: true } });
        if (!order || !voucher) return response.status(400).json({ message: "MÃ£ giáº£m giÃ¡ khÃ´ng tá»“n táº¡i hoáº·c háº¿t háº¡n" });
        let discount = voucher.discountType === "percentage"
            ? (Number(order.subTotal) * Number(voucher.discountValue)) / 100
            : Math.min(Number(voucher.discountValue), Number(order.subTotal));
        if (voucher.maxDiscount) discount = Math.min(discount, Number(voucher.maxDiscount));
        discount = Math.round(discount);
        await order.update({ discount, voucherId: voucher.id, total: Math.max(0, Number(order.subTotal) - discount - Number(order.pointsDiscount || 0)) });
        return response.status(200).json({ success: true, message: "Ãp dá»¥ng mÃ£ thÃ nh cÃ´ng", data: { newTotal: order.total } });
    } catch (error) {
        return response.status(500).json({ message: "Lá»—i server khi Ã¡p dá»¥ng voucher" });
    }
}

export async function removeVoucherFromTableOrder(request, response) {
    try {
        const order = await TableOrder.findByPk(request.params.id);
        if (!order) return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y Ä‘Æ¡n" });
        await order.update({ discount: 0, voucherId: null, total: Math.max(0, Number(order.subTotal) - Number(order.pointsDiscount || 0)) });
        return response.status(200).json({ success: true, message: "ÄÃ£ há»§y mÃ£ giáº£m giÃ¡" });
    } catch (error) {
        return response.status(500).json({ message: "Lá»—i server" });
    }
}

export async function applyRewardPointsToTableOrder(request, response) {
    try {
        const { pointsToUse } = request.body;
        const order = await TableOrder.findByPk(request.params.id);
        const user = await User.findByPk(request.userId);
        if (!order || !user || Number(user.rewardsPoint || 0) < Number(pointsToUse || 0)) {
            return response.status(400).json({ message: "KhÃ´ng Ä‘á»§ Ä‘iá»ƒm thÆ°á»Ÿng" });
        }
        const POINT_VALUE = 1000;
        const currentSubTotalAfterVoucher = Math.max(0, Number(order.subTotal) - Number(order.discount || 0));
        const actualDiscount = Math.min(Number(pointsToUse) * POINT_VALUE, Math.floor(currentSubTotalAfterVoucher * 0.5));
        const actualPointsUsed = Math.ceil(actualDiscount / POINT_VALUE);
        await order.update({ pointsUsed: actualPointsUsed, pointsDiscount: actualDiscount, total: Math.max(0, currentSubTotalAfterVoucher - actualDiscount) });
        return response.status(200).json({ success: true, message: "Ãp dá»¥ng Ä‘iá»ƒm thÆ°á»Ÿng thÃ nh cÃ´ng", data: { newTotal: order.total, pointsUsed: actualPointsUsed } });
    } catch (error) {
        return response.status(500).json({ message: "Lá»—i khi Ã¡p dá»¥ng Ä‘iá»ƒm" });
    }
}

export async function cancelRewardPoints(request, response) {
    try {
        const order = await TableOrder.findByPk(request.params.id);
        if (!order) return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y Ä‘Æ¡n" });
        await order.update({ pointsUsed: 0, pointsDiscount: 0, total: Math.max(0, Number(order.subTotal) - Number(order.discount || 0)) });
        return response.status(200).json({ success: true, message: "ÄÃ£ há»§y dÃ¹ng Ä‘iá»ƒm thÆ°á»Ÿng" });
    } catch (error) {
        return response.status(500).json({ message: "Lá»—i server" });
    }
}

export async function getUserTableOrders(request, response) {
    try {
        const orders = await TableOrder.findAll({ where: { userId: request.userId }, include: orderIncludes(), order: [["createdAt", "DESC"]] });
        return response.status(200).json({ message: "Láº¥y lá»‹ch sá»­ Ä‘Æ¡n hÃ ng thÃ nh cÃ´ng", error: false, success: true, data: orders.map(serializeOrder) });
    } catch (error) {
        return response.status(500).json({ message: error.message || "Lá»—i khi láº¥y lá»‹ch sá»­ Ä‘Æ¡n hÃ ng", error: true, success: false });
    }
}
