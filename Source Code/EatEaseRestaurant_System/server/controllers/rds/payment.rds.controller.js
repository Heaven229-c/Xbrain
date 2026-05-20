import { rdsModels } from "../../rds/index.js";

const { Payment, TableOrder, User } = rdsModels;

function receiptNumber() {
    return `REC-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

function serializePayment(payment) {
    if (!payment) return null;
    const data = payment.toJSON ? payment.toJSON() : payment;
    return { _id: data.id, ...data };
}

export async function markAsPaid(request, response) {
    try {
        if (!["ADMIN", "CASHIER", "WAITER"].includes(request.user?.role)) {
            return response.status(403).json({ message: "Báº¡n khÃ´ng cÃ³ quyá»n thá»±c hiá»‡n hÃ nh Ä‘á»™ng nÃ y", error: true, success: false });
        }
        const { tableOrderId, amount, notes } = request.body;
        const payment = await Payment.create({
            amount,
            currency: "VND",
            paymentMethod: "cash",
            paymentStatus: "completed",
            userId: request.userId,
            tableOrderId: tableOrderId || null,
            notes,
            processor: "local",
            processedAt: new Date(),
            receiptNumber: receiptNumber(),
        });
        if (tableOrderId) {
            await TableOrder.update({ paymentMethod: "cash", paymentStatus: "paid", paidAt: new Date(), paymentId: payment.id }, { where: { id: tableOrderId } });
        }
        return response.status(200).json({
            message: "Thanh toÃ¡n tiá»n máº·t thÃ nh cÃ´ng",
            error: false,
            success: true,
            data: { paymentId: payment.id, receiptNumber: payment.receiptNumber, amount: payment.amount, paymentStatus: payment.paymentStatus },
        });
    } catch (error) {
        return response.status(500).json({ message: "Lá»—i khi xá»­ lÃ½ thanh toÃ¡n", error: true, success: false });
    }
}

export async function createStripeSession(request, response) {
    if (!process.env.STRIPE_SECRET_KEY) {
        return response.status(500).json({ message: "STRIPE_SECRET_KEY is not configured", error: true, success: false });
    }
    try {
        const { tableOrderId, amount, items = [] } = request.body;
        const { default: stripe } = await import("../../config/stripe.js");
        const payment = await Payment.create({ amount, currency: "VND", paymentMethod: "stripe", paymentStatus: "processing", userId: request.userId, tableOrderId: tableOrderId || null, processor: "stripe" });
        const session = await stripe.checkout.sessions.create({
            client_reference_id: payment.id,
            customer_email: request.user?.email,
            payment_method_types: ["card"],
            line_items: items.map((item) => ({ price_data: { currency: "vnd", product_data: { name: item.name, description: item.description || "" }, unit_amount: Math.round(Number(item.price)) }, quantity: item.quantity })),
            mode: "payment",
            success_url: `${process.env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${process.env.CLIENT_URL}/payment/cancel`,
            metadata: { tableOrderId: tableOrderId || "", userId: request.userId },
        });
        await payment.update({ stripeSessionId: session.id, stripeCustomerId: session.customer });
        return response.status(200).json({ message: "Táº¡o phiÃªn thanh toÃ¡n Stripe thÃ nh cÃ´ng", error: false, success: true, data: { sessionId: session.id, url: session.url, paymentId: payment.id } });
    } catch (error) {
        return response.status(500).json({ message: "Lá»—i khi táº¡o phiÃªn thanh toÃ¡n", error: true, success: false });
    }
}

export async function handleStripeWebhook(request, response) {
    return response.status(501).json({ received: false, message: "RDS payment webhook requires replay-tested Stripe configuration" });
}

export async function getPaymentDetails(request, response) {
    try {
        const payment = await Payment.findByPk(request.params.paymentId, { include: [{ model: User, as: "user", attributes: ["id", "name", "email", "role"] }, { model: TableOrder, as: "tableOrder" }] });
        if (!payment) return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y thÃ´ng tin thanh toÃ¡n", error: true, success: false });
        if (payment.userId !== request.userId && request.user?.role !== "ADMIN") {
            return response.status(403).json({ message: "Báº¡n khÃ´ng cÃ³ quyá»n xem thÃ´ng tin nÃ y", error: true, success: false });
        }
        return response.status(200).json({ message: "Láº¥y thÃ´ng tin thanh toÃ¡n thÃ nh cÃ´ng", error: false, success: true, data: serializePayment(payment) });
    } catch (error) {
        return response.status(500).json({ message: "Lá»—i khi láº¥y thÃ´ng tin thanh toÃ¡n", error: true, success: false });
    }
}

export async function processRefund(request, response) {
    try {
        if (!["ADMIN", "CASHIER"].includes(request.user?.role)) {
            return response.status(403).json({ message: "Báº¡n khÃ´ng cÃ³ quyá»n thá»±c hiá»‡n hÃ nh Ä‘á»™ng nÃ y", error: true, success: false });
        }
        const { paymentId, amount, reason } = request.body;
        const payment = await Payment.findByPk(paymentId);
        if (!payment) return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y thanh toÃ¡n", error: true, success: false });
        await payment.update({ refundStatus: Number(amount) < Number(payment.amount) ? "partial" : "full", refundAmount: amount, refundReason: reason, refundRequestedAt: new Date(), refundRequestedBy: request.userId });
        return response.status(200).json({ message: "HoÃ n tiá»n thÃ nh cÃ´ng", error: false, success: true, data: { paymentId: payment.id, refundAmount: payment.refundAmount, refundStatus: payment.refundStatus } });
    } catch (error) {
        return response.status(500).json({ message: "Lá»—i khi xá»­ lÃ½ hoÃ n tiá»n", error: true, success: false });
    }
}

export async function generateReceipt(request, response) {
    try {
        const payment = await Payment.findByPk(request.body.paymentId, { include: [{ model: User, as: "user", attributes: ["name", "email", "mobile"] }, { model: TableOrder, as: "tableOrder" }] });
        if (!payment) return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y thanh toÃ¡n", error: true, success: false });
        if (!payment.receiptNumber) await payment.update({ receiptNumber: receiptNumber() });
        return response.status(200).json({ message: "Táº¡o hÃ³a Ä‘Æ¡n thÃ nh cÃ´ng", error: false, success: true, data: { receiptNumber: payment.receiptNumber, date: payment.createdAt, customer: payment.user, total: payment.amount, paymentMethod: payment.paymentMethod, paymentStatus: payment.paymentStatus, notes: payment.notes } });
    } catch (error) {
        return response.status(500).json({ message: "Lá»—i khi táº¡o hÃ³a Ä‘Æ¡n", error: true, success: false });
    }
}
