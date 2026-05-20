import dotenv from "dotenv";
import mongoose from "mongoose";

import CategoryModel from "../models/category.model.js";
import SubCategoryModel from "../models/subCategory.model.js";
import ProductModel from "../models/product.model.js";
import TableModel from "../models/table.model.js";
import UserModel from "../models/user.model.js";
import CustomerModel from "../models/customer.model.js";
import VoucherModel from "../models/voucher.model.js";
import BookingModel from "../models/booking.model.js";
import TableOrderModel from "../models/tableOrder.model.js";
import PaymentModel from "../models/payment.model.js";
import LoyaltyTransactionModel from "../models/loyaltyTransaction.model.js";
import SupportChatModel from "../models/supportChat.model.js";
import AiChatModel from "../models/aiChat.model.js";

import { sequelize, rdsModels } from "../rds/index.js";
import { assertRdsEnv } from "../rds/sequelize.js";

dotenv.config();

const {
    Category,
    SubCategory,
    Product,
    RestaurantTable,
    User,
    Customer,
    Booking,
    BookingPreOrderItem,
    TableOrder,
    TableOrderItem,
    Voucher,
    Payment,
    LoyaltyTransaction,
    SupportChat,
    SupportChatMessage,
    AiChat,
    AiChatMessage,
    ProductCategory,
    ProductSubCategory,
    SubCategoryCategory,
    VoucherProduct,
    VoucherCategory,
    VoucherUser,
} = rdsModels;

function oid(value) {
    return value ? String(value) : null;
}

function dateOrNull(value) {
    return value ? new Date(value) : null;
}

async function upsertCategories() {
    const docs = await CategoryModel.find({}).lean();
    for (const doc of docs) {
        await Category.upsert({
            id: oid(doc._id),
            name: doc.name,
            description: doc.description || "",
            image: doc.image || "",
            isDeleted: Boolean(doc.isDeleted),
            deletedAt: dateOrNull(doc.deletedAt),
            createdAt: dateOrNull(doc.createdAt) || new Date(),
            updatedAt: dateOrNull(doc.updatedAt) || new Date(),
        });
    }
    return docs.length;
}

async function upsertSubCategories() {
    const docs = await SubCategoryModel.find({}).lean();
    for (const doc of docs) {
        await SubCategory.upsert({
            id: oid(doc._id),
            name: doc.name || "",
            image: doc.image || "",
            createdAt: dateOrNull(doc.createdAt) || new Date(),
            updatedAt: dateOrNull(doc.updatedAt) || new Date(),
        });

        for (const categoryId of doc.category || []) {
            await SubCategoryCategory.upsert({
                subCategoryId: oid(doc._id),
                categoryId: oid(categoryId),
            });
        }
    }
    return docs.length;
}

async function upsertProducts() {
    const docs = await ProductModel.find({}).lean();
    for (const doc of docs) {
        await Product.upsert({
            id: oid(doc._id),
            name: doc.name || null,
            image: doc.image || [],
            price: doc.price || 0,
            discount: doc.discount || 0,
            description: doc.description || "",
            moreDetails: doc.more_details || {},
            publish: doc.publish !== false,
            stock: doc.stock ?? null,
            status: doc.status || "available",
            preparationTime: doc.preparationTime ?? 15,
            isFeatured: Boolean(doc.isFeatured),
            options: doc.options || [],
            isDeleted: Boolean(doc.isDeleted),
            deletedAt: dateOrNull(doc.deletedAt),
            createdAt: dateOrNull(doc.createdAt) || new Date(),
            updatedAt: dateOrNull(doc.updatedAt) || new Date(),
        });

        for (const categoryId of doc.category || []) {
            await ProductCategory.upsert({
                productId: oid(doc._id),
                categoryId: oid(categoryId),
            });
        }

        for (const subCategoryId of doc.subCategory || []) {
            await ProductSubCategory.upsert({
                productId: oid(doc._id),
                subCategoryId: oid(subCategoryId),
            });
        }
    }
    return docs.length;
}

async function upsertTables() {
    const docs = await TableModel.find({}).lean();
    for (const doc of docs) {
        await RestaurantTable.upsert({
            id: oid(doc._id),
            tableNumber: doc.tableNumber,
            capacity: doc.capacity,
            status: doc.status || "available",
            location: doc.location || "",
            qrCode: doc.qrCode || null,
            qrCodeToken: doc.qrCodeToken || null,
            tableAccountId: oid(doc.tableAccountId),
            description: doc.description || "",
            isActive: doc.isActive !== false,
            createdAt: dateOrNull(doc.createdAt) || new Date(),
            updatedAt: dateOrNull(doc.updatedAt) || new Date(),
        });
    }
    return docs.length;
}

async function upsertUsers() {
    const docs = await UserModel.find({}).lean();
    for (const doc of docs) {
        await User.upsert({
            id: oid(doc._id),
            name: doc.name,
            email: doc.email,
            password: doc.password || null,
            googleId: doc.googleId || null,
            facebookId: doc.facebookId || null,
            avatar: doc.avatar || "",
            mobile: doc.mobile || null,
            refreshToken: doc.refresh_token || "",
            verifyEmail: Boolean(doc.verify_email),
            lastLoginDate: dateOrNull(doc.last_login_date),
            status: doc.status || "Active",
            role: doc.role || "CUSTOMER",
            employeeId: doc.employeeId || null,
            hireDate: doc.hireDate || null,
            position: doc.position || null,
            employeeStatus: doc.employeeStatus || "active",
            linkedTableId: oid(doc.linkedTableId),
            rewardsPoint: doc.rewardsPoint || 0,
            tierPoints: doc.tierPoints || 0,
            tierLevel: doc.tierLevel || "bronze",
            tierPointsMultiplier: doc.tierBenefits?.pointsMultiplier || 1.0,
            forgotPasswordOtp: doc.forgot_password_otp || null,
            forgotPasswordExpiry: dateOrNull(doc.forgot_password_expiry),
            isDeleted: Boolean(doc.isDeleted),
            deletedAt: dateOrNull(doc.deletedAt),
            createdAt: dateOrNull(doc.createdAt) || new Date(),
            updatedAt: dateOrNull(doc.updatedAt) || new Date(),
        });
    }
    return docs.length;
}

async function upsertCustomers() {
    const docs = await CustomerModel.find({}).lean();
    for (const doc of docs) {
        await Customer.upsert({
            id: oid(doc._id),
            name: doc.name || "",
            phone: doc.phone || null,
            totalPoints: doc.totalPoints || 0,
            visitCount: doc.visitCount || 0,
            lastVisit: dateOrNull(doc.lastVisit),
            createdAt: dateOrNull(doc.createdAt) || new Date(),
            updatedAt: dateOrNull(doc.updatedAt) || new Date(),
        });
    }
    return docs.length;
}

async function upsertVouchers() {
    const docs = await VoucherModel.find({}).lean();
    for (const doc of docs) {
        await Voucher.upsert({
            id: oid(doc._id),
            code: doc.code,
            name: doc.name,
            description: doc.description || "",
            discountType: doc.discountType,
            discountValue: doc.discountValue || 0,
            minOrderValue: doc.minOrderValue || 0,
            maxDiscount: doc.maxDiscount ?? null,
            startDate: doc.startDate,
            endDate: doc.endDate,
            usageLimit: doc.usageLimit ?? null,
            usageCount: doc.usageCount || 0,
            isActive: doc.isActive !== false,
            isFirstTimeCustomer: Boolean(doc.isFirstTimeCustomer),
            applyForAllProducts: doc.applyForAllProducts !== false,
            createdAt: dateOrNull(doc.createdAt) || new Date(),
            updatedAt: dateOrNull(doc.updatedAt) || new Date(),
        });

        for (const productId of doc.products || []) {
            await VoucherProduct.upsert({ voucherId: oid(doc._id), productId: oid(productId) });
        }
        for (const categoryId of doc.categories || []) {
            await VoucherCategory.upsert({ voucherId: oid(doc._id), categoryId: oid(categoryId) });
        }
        for (const userId of doc.usersUsed || []) {
            await VoucherUser.upsert({ voucherId: oid(doc._id), userId: oid(userId) });
        }
    }
    return docs.length;
}

async function upsertBookings() {
    const docs = await BookingModel.find({}).lean();
    for (const doc of docs) {
        await Booking.upsert({
            id: oid(doc._id),
            customerName: doc.customerName,
            phone: doc.phone,
            email: doc.email || "",
            tableId: oid(doc.tableId),
            numberOfGuests: doc.numberOfGuests,
            bookingDate: doc.bookingDate ? new Date(doc.bookingDate).toISOString().slice(0, 10) : null,
            bookingTime: doc.bookingTime,
            status: doc.status || "pending",
            specialRequests: doc.specialRequests || "",
            cancelledBy: doc.cancelledBy || null,
            cancelledAt: dateOrNull(doc.cancelledAt),
            userId: oid(doc.userId),
            createdBy: doc.createdBy || "customer",
            preOrderId: oid(doc.preOrderId),
            hasPreOrder: Boolean(doc.hasPreOrder),
            preOrderTotal: doc.preOrderTotal || 0,
            depositRequired: Boolean(doc.depositRequired),
            depositAmount: doc.depositAmount || 0,
            depositStatus: doc.depositStatus || "not_required",
            depositPaid: Boolean(doc.depositPaid),
            depositPaidAt: dateOrNull(doc.depositPaidAt),
            stripeDepositSessionId: doc.stripeDepositSessionId || null,
            stripeDepositPaymentIntentId: doc.stripeDepositPaymentIntentId || null,
            paymentIntentId: doc.paymentIntentId || null,
            createdAt: dateOrNull(doc.createdAt) || new Date(),
            updatedAt: dateOrNull(doc.updatedAt) || new Date(),
        });

        await BookingPreOrderItem.destroy({ where: { bookingId: oid(doc._id) } });
        const items = Array.isArray(doc.preOrderItems) ? doc.preOrderItems : [];
        for (const item of items) {
            await BookingPreOrderItem.create({
                bookingId: oid(doc._id),
                productId: oid(item.productId),
                name: item.name,
                price: item.price || 0,
                quantity: item.quantity || 1,
                image: item.image || "",
                createdAt: dateOrNull(doc.createdAt) || new Date(),
            });
        }
    }
    return docs.length;
}

async function upsertTableOrders() {
    const docs = await TableOrderModel.find({}).lean();
    for (const doc of docs) {
        await TableOrder.upsert({
            id: oid(doc._id),
            tableId: oid(doc.tableId),
            tableNumber: doc.tableNumber || null,
            userId: oid(doc.userId),
            customerId: oid(doc.customerId),
            subTotal: doc.subTotal || 0,
            discount: doc.discount || 0,
            voucherId: oid(doc.voucherId),
            total: doc.total || 0,
            status: doc.status || "active",
            sentToKitchenAt: dateOrNull(doc.sentToKitchenAt),
            paymentRequest: doc.paymentRequest || null,
            checkedOutAt: dateOrNull(doc.checkedOutAt),
            paidAt: dateOrNull(doc.paidAt),
            paymentMethod: doc.paymentMethod || null,
            paymentStatus: doc.paymentStatus || "pending",
            paymentId: oid(doc.paymentId),
            stripeSessionId: doc.stripeSessionId || null,
            expectedTotal: doc.expectedTotal ?? null,
            billChangedAfterPayment: Boolean(doc.billChangedAfterPayment),
            pointsUsed: doc.pointsUsed || 0,
            pointsDiscount: doc.pointsDiscount || 0,
            rewardPointsEarned: doc.rewardPointsEarned || 0,
            createdAt: dateOrNull(doc.createdAt) || new Date(),
            updatedAt: dateOrNull(doc.updatedAt) || new Date(),
        });

        await TableOrderItem.destroy({ where: { tableOrderId: oid(doc._id) } });
        const items = Array.isArray(doc.items) ? doc.items : [];
        for (const item of items) {
            await TableOrderItem.create({
                id: oid(item._id),
                tableOrderId: oid(doc._id),
                productId: oid(item.productId),
                name: item.name || "",
                price: item.price || 0,
                quantity: item.quantity || 1,
                note: item.note || "",
                kitchenStatus: item.kitchenStatus || "pending",
                sentAt: dateOrNull(item.sentAt),
                cookingStartAt: dateOrNull(item.cookingStartAt),
                readyAt: dateOrNull(item.readyAt),
                servedAt: dateOrNull(item.servedAt),
                addedAt: dateOrNull(item.addedAt),
                createdAt: dateOrNull(doc.createdAt) || new Date(),
            });
        }
    }
    return docs.length;
}

async function upsertPayments() {
    const docs = await PaymentModel.find({}).lean();
    for (const doc of docs) {
        await Payment.upsert({
            id: oid(doc._id),
            amount: doc.amount || 0,
            currency: doc.currency || "VND",
            paymentMethod: doc.paymentMethod || "cash",
            paymentStatus: doc.paymentStatus || "pending",
            userId: oid(doc.userId),
            tableOrderId: oid(doc.tableOrderId),
            stripePaymentIntentId: doc.stripePaymentIntentId || null,
            stripeSessionId: doc.stripeSessionId || null,
            stripeCustomerId: doc.stripeCustomerId || null,
            processor: doc.processingDetails?.processor || "local",
            processedAt: dateOrNull(doc.processingDetails?.processedAt),
            receiptNumber: doc.receiptNumber || null,
            refundStatus: doc.refundStatus || "none",
            refundAmount: doc.refundAmount || 0,
            refundReason: doc.refundReason || null,
            stripeRefundId: doc.refundDetails?.stripeRefundId || null,
            refundedAt: dateOrNull(doc.refundDetails?.refundedAt),
            refundRequestedAt: dateOrNull(doc.refundDetails?.refundRequestedAt),
            refundRequestedBy: oid(doc.refundDetails?.refundRequestedBy),
            refundApprovedBy: oid(doc.refundDetails?.refundApprovedBy),
            refundApprovedAt: dateOrNull(doc.refundDetails?.refundApprovedAt),
            failureReason: doc.failureReason || null,
            failureCode: doc.failureCode || null,
            retryCount: doc.retryCount || 0,
            lastRetryAt: dateOrNull(doc.lastRetryAt),
            notes: doc.notes || null,
            createdAt: dateOrNull(doc.createdAt) || new Date(),
            updatedAt: dateOrNull(doc.updatedAt) || new Date(),
        });
    }
    return docs.length;
}

async function upsertLoyaltyTransactions() {
    const docs = await LoyaltyTransactionModel.find({}).lean();
    let migrated = 0;
    for (const doc of docs) {
        if (!doc.userId || !doc.orderId) continue;
        await LoyaltyTransaction.upsert({
            id: oid(doc._id),
            userId: oid(doc.userId),
            orderId: oid(doc.orderId),
            pointsChange: doc.pointsChange || 0,
            type: doc.type || "earn",
            balanceAfter: doc.balanceAfter || 0,
            description: doc.description || "",
            createdAt: dateOrNull(doc.createdAt) || new Date(),
            updatedAt: dateOrNull(doc.updatedAt) || new Date(),
        });
        migrated += 1;
    }
    return migrated;
}

async function upsertSupportChats() {
    const docs = await SupportChatModel.find({}).lean();
    for (const doc of docs) {
        await SupportChat.upsert({
            id: oid(doc._id),
            conversationId: doc.conversationId,
            customerName: doc.customerName || "Guest",
            customerId: doc.customerId || null,
            tableNumber: doc.tableNumber || null,
            assignedWaiterId: doc.assignedWaiterId || null,
            assignedWaiterName: doc.assignedWaiterName || null,
            assignedAt: dateOrNull(doc.assignedAt),
            requestStatus: doc.requestStatus || "waiting",
            status: doc.status || "open",
            unreadByWaiter: doc.unreadByWaiter || 0,
            unreadByCustomer: doc.unreadByCustomer || 0,
            lastMessage: doc.lastMessage || "",
            lastMessageAt: dateOrNull(doc.lastMessageAt),
            expiresAt: dateOrNull(doc.expiresAt),
            createdAt: dateOrNull(doc.createdAt) || new Date(),
            updatedAt: dateOrNull(doc.updatedAt) || new Date(),
        });

        await SupportChatMessage.destroy({ where: { supportChatId: oid(doc._id) } });
        const messages = Array.isArray(doc.messages) ? doc.messages : [];
        for (const message of messages) {
            await SupportChatMessage.create({
                id: oid(message._id),
                supportChatId: oid(doc._id),
                sender: message.sender || "",
                senderName: message.senderName || "",
                senderRole: message.senderRole || "customer",
                text: message.text || "",
                createdAt: dateOrNull(message.createdAt) || new Date(),
                updatedAt: dateOrNull(message.updatedAt) || new Date(),
            });
        }
    }
    return docs.length;
}

async function upsertAiChats() {
    const docs = await AiChatModel.find({}).lean();
    for (const doc of docs) {
        await AiChat.upsert({
            id: oid(doc._id),
            userId: oid(doc.userId),
            sessionId: doc.sessionId,
            sessionStartedAt: dateOrNull(doc.sessionStartedAt),
            sessionEndedAt: dateOrNull(doc.sessionEndedAt),
            language: doc.language || "vi",
            currentOrderId: oid(doc.currentOrderId),
            totalTurns: doc.totalTurns || 0,
            userRating: doc.userRating ?? null,
            wasHelpful: doc.wasHelpful ?? null,
            escalatedToStaff: Boolean(doc.escalatedToStaff),
            escalatedAt: dateOrNull(doc.escalatedAt),
            createdAt: dateOrNull(doc.createdAt) || new Date(),
            updatedAt: dateOrNull(doc.updatedAt) || new Date(),
        });

        await AiChatMessage.destroy({ where: { aiChatId: oid(doc._id) } });
        const messages = Array.isArray(doc.messages) ? doc.messages : [];
        for (const message of messages) {
            await AiChatMessage.create({
                id: oid(message._id),
                aiChatId: oid(doc._id),
                role: message.role || "user",
                content: message.content || "",
                relatedProducts: (message.relatedProducts || []).map(oid).filter(Boolean),
                createdAt: dateOrNull(message.createdAt) || new Date(),
                updatedAt: dateOrNull(message.updatedAt) || new Date(),
            });
        }
    }
    return docs.length;
}

async function main() {
    const mongoUrl = process.env.MONGODB_URL || process.env.MONGODB_URI;
    if (!mongoUrl) {
        throw new Error("Missing MONGODB_URL or MONGODB_URI.");
    }

    assertRdsEnv();
    await mongoose.connect(mongoUrl);
    await sequelize.authenticate();
    await sequelize.sync();

    const totals = {};
    totals.categories = await upsertCategories();
    totals.subCategories = await upsertSubCategories();
    totals.products = await upsertProducts();
    totals.tables = await upsertTables();
    totals.users = await upsertUsers();
    totals.customers = await upsertCustomers();
    totals.vouchers = await upsertVouchers();
    totals.bookings = await upsertBookings();
    totals.tableOrders = await upsertTableOrders();
    totals.payments = await upsertPayments();
    totals.loyaltyTransactions = await upsertLoyaltyTransactions();
    totals.supportChats = await upsertSupportChats();
    totals.aiChats = await upsertAiChats();

    console.table(totals);
}

try {
    await main();
} catch (error) {
    console.error("Mongo to RDS migration failed:", error);
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
    await sequelize.close();
}
