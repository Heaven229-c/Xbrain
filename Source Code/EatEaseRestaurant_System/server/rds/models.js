import { DataTypes } from "sequelize";
import sequelize from "./sequelize.js";
import { attachLegacyIdHook } from "./id.js";

const legacyId = () => ({
    type: DataTypes.CHAR(24),
    primaryKey: true,
    allowNull: false,
});

const money = () => ({
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    defaultValue: 0,
});

export const User = sequelize.define("User", {
    id: legacyId(),
    name: { type: DataTypes.STRING(160), allowNull: false },
    email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    password: { type: DataTypes.STRING(255) },
    googleId: { type: DataTypes.STRING(255), unique: true },
    facebookId: { type: DataTypes.STRING(255), unique: true },
    avatar: { type: DataTypes.TEXT },
    mobile: { type: DataTypes.STRING(40) },
    refreshToken: { type: DataTypes.TEXT, field: "refresh_token" },
    verifyEmail: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    lastLoginDate: { type: DataTypes.DATE },
    status: { type: DataTypes.ENUM("Active", "Inactive", "Suspended"), allowNull: false, defaultValue: "Active" },
    role: { type: DataTypes.ENUM("ADMIN", "WAITER", "CHEF", "CASHIER", "CUSTOMER", "TABLE"), allowNull: false, defaultValue: "CUSTOMER" },
    employeeId: { type: DataTypes.STRING(80), unique: true },
    hireDate: { type: DataTypes.DATEONLY },
    position: { type: DataTypes.STRING(120) },
    employeeStatus: { type: DataTypes.ENUM("active", "inactive", "on_leave"), allowNull: false, defaultValue: "active" },
    linkedTableId: { type: DataTypes.CHAR(24) },
    rewardsPoint: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    tierPoints: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    tierLevel: { type: DataTypes.ENUM("bronze", "silver", "gold", "diamond"), allowNull: false, defaultValue: "bronze" },
    tierPointsMultiplier: { type: DataTypes.DECIMAL(4, 2), allowNull: false, defaultValue: 1.0 },
    forgotPasswordOtp: { type: DataTypes.STRING(20) },
    forgotPasswordExpiry: { type: DataTypes.DATE },
    isDeleted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    deletedAt: { type: DataTypes.DATE },
}, {
    tableName: "users",
    indexes: [
        { fields: ["email"] },
        { fields: ["mobile"] },
        { fields: ["tier_level"] },
        { fields: ["rewards_point"] },
    ],
});

export const Category = sequelize.define("Category", {
    id: legacyId(),
    name: { type: DataTypes.STRING(100), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: false, defaultValue: "" },
    image: { type: DataTypes.TEXT },
    isDeleted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    deletedAt: { type: DataTypes.DATE },
}, {
    tableName: "categories",
    indexes: [{ fields: ["is_deleted"] }],
});

export const SubCategory = sequelize.define("SubCategory", {
    id: legacyId(),
    name: { type: DataTypes.STRING(100), allowNull: false, defaultValue: "" },
    image: { type: DataTypes.TEXT },
}, {
    tableName: "sub_categories",
});

export const Product = sequelize.define("Product", {
    id: legacyId(),
    name: { type: DataTypes.STRING(180) },
    image: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    price: money(),
    discount: money(),
    description: { type: DataTypes.TEXT },
    moreDetails: { type: DataTypes.JSON, allowNull: false, defaultValue: {} },
    publish: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    stock: { type: DataTypes.INTEGER },
    status: { type: DataTypes.ENUM("available", "out_of_stock", "seasonal"), allowNull: false, defaultValue: "available" },
    preparationTime: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 15 },
    isFeatured: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    options: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    isDeleted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    deletedAt: { type: DataTypes.DATE },
}, {
    tableName: "products",
    indexes: [
        { fields: ["status"] },
        { fields: ["publish"] },
        { fields: ["is_deleted"] },
        { type: "FULLTEXT", fields: ["name", "description"] },
    ],
});

export const RestaurantTable = sequelize.define("RestaurantTable", {
    id: legacyId(),
    tableNumber: { type: DataTypes.STRING(40), allowNull: false, unique: true },
    capacity: { type: DataTypes.INTEGER, allowNull: false },
    status: { type: DataTypes.ENUM("available", "occupied", "reserved", "maintenance"), allowNull: false, defaultValue: "available" },
    location: { type: DataTypes.STRING(120), allowNull: false, defaultValue: "" },
    qrCode: { type: DataTypes.TEXT },
    qrCodeToken: { type: DataTypes.TEXT },
    tableAccountId: { type: DataTypes.CHAR(24) },
    description: { type: DataTypes.TEXT },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, {
    tableName: "restaurant_tables",
    indexes: [
        { fields: ["table_number"] },
        { fields: ["status"] },
        { fields: ["is_active"] },
        { fields: ["location"] },
    ],
});

export const Customer = sequelize.define("Customer", {
    id: legacyId(),
    name: { type: DataTypes.STRING(160), allowNull: false, defaultValue: "" },
    phone: { type: DataTypes.STRING(40), unique: true },
    totalPoints: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    visitCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    lastVisit: { type: DataTypes.DATE },
}, {
    tableName: "customers",
    indexes: [{ fields: ["phone"] }],
});

export const Booking = sequelize.define("Booking", {
    id: legacyId(),
    customerName: { type: DataTypes.STRING(160), allowNull: false },
    phone: { type: DataTypes.STRING(40), allowNull: false },
    email: { type: DataTypes.STRING(255) },
    tableId: { type: DataTypes.CHAR(24) },
    numberOfGuests: { type: DataTypes.INTEGER, allowNull: false },
    bookingDate: { type: DataTypes.DATEONLY, allowNull: false },
    bookingTime: { type: DataTypes.STRING(16), allowNull: false },
    status: { type: DataTypes.ENUM("pending", "confirmed", "cancelled", "completed"), allowNull: false, defaultValue: "pending" },
    specialRequests: { type: DataTypes.TEXT },
    cancelledBy: { type: DataTypes.ENUM("customer", "admin", "system") },
    cancelledAt: { type: DataTypes.DATE },
    userId: { type: DataTypes.CHAR(24) },
    createdBy: { type: DataTypes.ENUM("customer", "admin"), allowNull: false, defaultValue: "customer" },
    preOrderId: { type: DataTypes.CHAR(24) },
    hasPreOrder: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    preOrderTotal: money(),
    depositRequired: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    depositAmount: money(),
    depositStatus: { type: DataTypes.ENUM("not_required", "pending", "paid", "refunded"), allowNull: false, defaultValue: "not_required" },
    depositPaid: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    depositPaidAt: { type: DataTypes.DATE },
    stripeDepositSessionId: { type: DataTypes.STRING(255) },
    stripeDepositPaymentIntentId: { type: DataTypes.STRING(255) },
    paymentIntentId: { type: DataTypes.STRING(255) },
}, {
    tableName: "bookings",
    indexes: [
        { fields: ["booking_date", "booking_time"] },
        { fields: ["table_id"] },
        { fields: ["status"] },
        { fields: ["user_id"] },
        { fields: ["phone"] },
        { fields: ["email"] },
        { fields: ["deposit_status"] },
    ],
});

export const BookingPreOrderItem = sequelize.define("BookingPreOrderItem", {
    id: legacyId(),
    bookingId: { type: DataTypes.CHAR(24), allowNull: false },
    productId: { type: DataTypes.CHAR(24) },
    name: { type: DataTypes.STRING(180), allowNull: false },
    price: money(),
    quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    image: { type: DataTypes.TEXT },
}, {
    tableName: "booking_pre_order_items",
    updatedAt: false,
});

export const TableOrder = sequelize.define("TableOrder", {
    id: legacyId(),
    tableId: { type: DataTypes.CHAR(24) },
    tableNumber: { type: DataTypes.STRING(40) },
    userId: { type: DataTypes.CHAR(24) },
    customerId: { type: DataTypes.CHAR(24) },
    subTotal: money(),
    discount: money(),
    voucherId: { type: DataTypes.CHAR(24) },
    total: money(),
    status: { type: DataTypes.STRING(40), allowNull: false, defaultValue: "active" },
    sentToKitchenAt: { type: DataTypes.DATE },
    paymentRequest: { type: DataTypes.STRING(40) },
    checkedOutAt: { type: DataTypes.DATE },
    paidAt: { type: DataTypes.DATE },
    paymentMethod: { type: DataTypes.STRING(40) },
    paymentStatus: { type: DataTypes.STRING(80), allowNull: false, defaultValue: "pending" },
    paymentId: { type: DataTypes.CHAR(24) },
    stripeSessionId: { type: DataTypes.STRING(255) },
    expectedTotal: { type: DataTypes.DECIMAL(12, 2) },
    billChangedAfterPayment: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    pointsUsed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    pointsDiscount: money(),
    rewardPointsEarned: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
}, {
    tableName: "table_orders",
    indexes: [
        { fields: ["table_id", "status"] },
        { fields: ["table_number", "status"] },
        { fields: ["user_id"] },
        { fields: ["customer_id"] },
        { fields: ["payment_status"] },
        { fields: ["created_at"] },
    ],
});

export const TableOrderItem = sequelize.define("TableOrderItem", {
    id: legacyId(),
    tableOrderId: { type: DataTypes.CHAR(24), allowNull: false },
    productId: { type: DataTypes.CHAR(24), allowNull: false },
    name: { type: DataTypes.STRING(180), allowNull: false },
    price: money(),
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    note: { type: DataTypes.TEXT },
    kitchenStatus: { type: DataTypes.ENUM("pending", "cooking", "ready", "served"), allowNull: false, defaultValue: "pending" },
    sentAt: { type: DataTypes.DATE },
    cookingStartAt: { type: DataTypes.DATE },
    readyAt: { type: DataTypes.DATE },
    servedAt: { type: DataTypes.DATE },
    addedAt: { type: DataTypes.DATE },
}, {
    tableName: "table_order_items",
    updatedAt: false,
});

export const Voucher = sequelize.define("Voucher", {
    id: legacyId(),
    code: { type: DataTypes.STRING(80), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(160), allowNull: false },
    description: { type: DataTypes.TEXT },
    discountType: { type: DataTypes.ENUM("percentage", "fixed"), allowNull: false },
    discountValue: money(),
    minOrderValue: money(),
    maxDiscount: { type: DataTypes.DECIMAL(12, 2) },
    startDate: { type: DataTypes.DATE, allowNull: false },
    endDate: { type: DataTypes.DATE, allowNull: false },
    usageLimit: { type: DataTypes.INTEGER },
    usageCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    isFirstTimeCustomer: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    applyForAllProducts: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, {
    tableName: "vouchers",
    indexes: [{ fields: ["code", "is_active", "start_date", "end_date"] }],
});

export const Payment = sequelize.define("Payment", {
    id: legacyId(),
    amount: money(),
    currency: { type: DataTypes.ENUM("VND", "USD"), allowNull: false, defaultValue: "VND" },
    paymentMethod: { type: DataTypes.ENUM("cash", "stripe"), allowNull: false },
    paymentStatus: { type: DataTypes.ENUM("pending", "processing", "completed", "failed", "refunded"), allowNull: false, defaultValue: "pending" },
    userId: { type: DataTypes.CHAR(24) },
    tableOrderId: { type: DataTypes.CHAR(24) },
    stripePaymentIntentId: { type: DataTypes.STRING(255), unique: true },
    stripeSessionId: { type: DataTypes.STRING(255), unique: true },
    stripeCustomerId: { type: DataTypes.STRING(255) },
    processor: { type: DataTypes.ENUM("stripe", "local"), allowNull: false, defaultValue: "local" },
    processedAt: { type: DataTypes.DATE },
    receiptNumber: { type: DataTypes.STRING(120), unique: true },
    refundStatus: { type: DataTypes.ENUM("none", "partial", "full"), allowNull: false, defaultValue: "none" },
    refundAmount: money(),
    refundReason: { type: DataTypes.TEXT },
    stripeRefundId: { type: DataTypes.STRING(255) },
    refundedAt: { type: DataTypes.DATE },
    refundRequestedAt: { type: DataTypes.DATE },
    refundRequestedBy: { type: DataTypes.CHAR(24) },
    refundApprovedBy: { type: DataTypes.CHAR(24) },
    refundApprovedAt: { type: DataTypes.DATE },
    failureReason: { type: DataTypes.TEXT },
    failureCode: { type: DataTypes.STRING(80) },
    retryCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    lastRetryAt: { type: DataTypes.DATE },
    notes: { type: DataTypes.TEXT },
}, {
    tableName: "payments",
    indexes: [
        { fields: ["user_id", "created_at"] },
        { fields: ["payment_status"] },
        { fields: ["table_order_id"] },
        { fields: ["created_at"] },
    ],
});

export const LoyaltyTransaction = sequelize.define("LoyaltyTransaction", {
    id: legacyId(),
    userId: { type: DataTypes.CHAR(24), allowNull: false },
    orderId: { type: DataTypes.CHAR(24), allowNull: false },
    pointsChange: { type: DataTypes.INTEGER, allowNull: false },
    type: { type: DataTypes.ENUM("earn", "redeem", "refund"), allowNull: false },
    balanceAfter: { type: DataTypes.INTEGER, allowNull: false },
    description: { type: DataTypes.TEXT },
}, {
    tableName: "loyalty_transactions",
    indexes: [{ fields: ["user_id", "created_at"] }],
});

export const AiChat = sequelize.define("AiChat", {
    id: legacyId(),
    userId: { type: DataTypes.CHAR(24) },
    sessionId: { type: DataTypes.STRING(120), allowNull: false, unique: true },
    sessionStartedAt: { type: DataTypes.DATE },
    sessionEndedAt: { type: DataTypes.DATE },
    language: { type: DataTypes.ENUM("vi", "en"), allowNull: false, defaultValue: "vi" },
    currentOrderId: { type: DataTypes.CHAR(24) },
    totalTurns: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    userRating: { type: DataTypes.INTEGER },
    wasHelpful: { type: DataTypes.BOOLEAN },
    escalatedToStaff: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    escalatedAt: { type: DataTypes.DATE },
}, {
    tableName: "ai_chats",
    indexes: [
        { fields: ["user_id", "created_at"] },
        { fields: ["session_id"] },
        { fields: ["escalated_to_staff"] },
    ],
});

export const AiChatMessage = sequelize.define("AiChatMessage", {
    id: legacyId(),
    aiChatId: { type: DataTypes.CHAR(24), allowNull: false },
    role: { type: DataTypes.ENUM("user", "ai"), allowNull: false },
    content: { type: DataTypes.TEXT, allowNull: false },
    relatedProducts: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
}, {
    tableName: "ai_chat_messages",
});

export const SupportChat = sequelize.define("SupportChat", {
    id: legacyId(),
    conversationId: { type: DataTypes.STRING(120), allowNull: false, unique: true },
    customerName: { type: DataTypes.STRING(160), allowNull: false },
    customerId: { type: DataTypes.STRING(80) },
    tableNumber: { type: DataTypes.STRING(40) },
    assignedWaiterId: { type: DataTypes.STRING(80) },
    assignedWaiterName: { type: DataTypes.STRING(160) },
    assignedAt: { type: DataTypes.DATE },
    requestStatus: { type: DataTypes.ENUM("waiting", "assigned", "active", "closed"), allowNull: false, defaultValue: "waiting" },
    status: { type: DataTypes.ENUM("open", "closed"), allowNull: false, defaultValue: "open" },
    unreadByWaiter: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    unreadByCustomer: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    lastMessage: { type: DataTypes.TEXT },
    lastMessageAt: { type: DataTypes.DATE },
    expiresAt: { type: DataTypes.DATE },
}, {
    tableName: "support_chats",
    indexes: [
        { fields: ["expires_at"] },
        { fields: ["customer_id", "status", "last_message_at"] },
    ],
});

export const SupportChatMessage = sequelize.define("SupportChatMessage", {
    id: legacyId(),
    supportChatId: { type: DataTypes.CHAR(24), allowNull: false },
    sender: { type: DataTypes.STRING(80), allowNull: false },
    senderName: { type: DataTypes.STRING(160), allowNull: false },
    senderRole: { type: DataTypes.ENUM("customer", "waiter", "admin"), allowNull: false },
    text: { type: DataTypes.TEXT, allowNull: false },
}, {
    tableName: "support_chat_messages",
});

export const ServiceRequest = sequelize.define("ServiceRequest", {
    id: legacyId(),
    tableId: { type: DataTypes.CHAR(24), allowNull: false },
    tableOrderId: { type: DataTypes.CHAR(24) },
    tableNumber: { type: DataTypes.STRING(40), allowNull: false },
    type: { type: DataTypes.ENUM("cancel_item", "assistance", "other"), allowNull: false, defaultValue: "cancel_item" },
    note: { type: DataTypes.TEXT },
    status: { type: DataTypes.ENUM("pending", "accepted", "done", "rejected"), allowNull: false, defaultValue: "pending" },
    handledBy: { type: DataTypes.CHAR(24) },
    handledAt: { type: DataTypes.DATE },
}, {
    tableName: "service_requests",
    indexes: [
        { fields: ["table_id", "status"] },
        { fields: ["created_at"] },
    ],
});

export const ProductCategory = sequelize.define("ProductCategory", {
    productId: { type: DataTypes.CHAR(24), primaryKey: true },
    categoryId: { type: DataTypes.CHAR(24), primaryKey: true },
}, { tableName: "product_categories", timestamps: false });

export const ProductSubCategory = sequelize.define("ProductSubCategory", {
    productId: { type: DataTypes.CHAR(24), primaryKey: true },
    subCategoryId: { type: DataTypes.CHAR(24), primaryKey: true },
}, { tableName: "product_sub_categories", timestamps: false });

export const SubCategoryCategory = sequelize.define("SubCategoryCategory", {
    subCategoryId: { type: DataTypes.CHAR(24), primaryKey: true },
    categoryId: { type: DataTypes.CHAR(24), primaryKey: true },
}, { tableName: "sub_category_categories", timestamps: false });

export const VoucherProduct = sequelize.define("VoucherProduct", {
    voucherId: { type: DataTypes.CHAR(24), primaryKey: true },
    productId: { type: DataTypes.CHAR(24), primaryKey: true },
}, { tableName: "voucher_products", timestamps: false });

export const VoucherCategory = sequelize.define("VoucherCategory", {
    voucherId: { type: DataTypes.CHAR(24), primaryKey: true },
    categoryId: { type: DataTypes.CHAR(24), primaryKey: true },
}, { tableName: "voucher_categories", timestamps: false });

export const VoucherUser = sequelize.define("VoucherUser", {
    voucherId: { type: DataTypes.CHAR(24), primaryKey: true },
    userId: { type: DataTypes.CHAR(24), primaryKey: true },
}, { tableName: "voucher_users_used", timestamps: false });

const generatedIdModels = [
    User,
    Category,
    SubCategory,
    Product,
    RestaurantTable,
    Customer,
    Booking,
    BookingPreOrderItem,
    TableOrder,
    TableOrderItem,
    Voucher,
    Payment,
    LoyaltyTransaction,
    AiChat,
    AiChatMessage,
    SupportChat,
    SupportChatMessage,
    ServiceRequest,
];

generatedIdModels.forEach(attachLegacyIdHook);

Category.belongsToMany(Product, { through: ProductCategory, foreignKey: "categoryId", otherKey: "productId" });
Product.belongsToMany(Category, { through: ProductCategory, foreignKey: "productId", otherKey: "categoryId" });
SubCategory.belongsToMany(Product, { through: ProductSubCategory, foreignKey: "subCategoryId", otherKey: "productId" });
Product.belongsToMany(SubCategory, { through: ProductSubCategory, foreignKey: "productId", otherKey: "subCategoryId" });
SubCategory.belongsToMany(Category, { through: SubCategoryCategory, foreignKey: "subCategoryId", otherKey: "categoryId" });

User.belongsTo(RestaurantTable, { foreignKey: "linkedTableId", as: "linkedTable", constraints: false });
RestaurantTable.belongsTo(User, { foreignKey: "tableAccountId", as: "tableAccount", constraints: false });
Booking.belongsTo(RestaurantTable, { foreignKey: "tableId", as: "table" });
Booking.belongsTo(User, { foreignKey: "userId", as: "user" });
Booking.hasMany(BookingPreOrderItem, { foreignKey: "bookingId", as: "preOrderItems" });
BookingPreOrderItem.belongsTo(Booking, { foreignKey: "bookingId", as: "booking" });

TableOrder.belongsTo(RestaurantTable, { foreignKey: "tableId", as: "table" });
TableOrder.belongsTo(User, { foreignKey: "userId", as: "user" });
TableOrder.belongsTo(Customer, { foreignKey: "customerId", as: "customer" });
TableOrder.hasMany(TableOrderItem, { foreignKey: "tableOrderId", as: "items" });
TableOrderItem.belongsTo(TableOrder, { foreignKey: "tableOrderId", as: "order" });
TableOrderItem.belongsTo(Product, { foreignKey: "productId", as: "product" });

Voucher.belongsToMany(Product, { through: VoucherProduct, foreignKey: "voucherId", otherKey: "productId" });
Voucher.belongsToMany(Category, { through: VoucherCategory, foreignKey: "voucherId", otherKey: "categoryId" });
Voucher.belongsToMany(User, { through: VoucherUser, foreignKey: "voucherId", otherKey: "userId", as: "usersUsed" });
Payment.belongsTo(User, { foreignKey: "userId", as: "user" });
Payment.belongsTo(TableOrder, { foreignKey: "tableOrderId", as: "tableOrder", constraints: false });
TableOrder.belongsTo(Payment, { foreignKey: "paymentId", as: "payment", constraints: false });
TableOrder.belongsTo(Voucher, { foreignKey: "voucherId", as: "voucher" });

LoyaltyTransaction.belongsTo(User, { foreignKey: "userId", as: "user" });
LoyaltyTransaction.belongsTo(TableOrder, { foreignKey: "orderId", as: "order" });
AiChat.belongsTo(User, { foreignKey: "userId", as: "user" });
AiChat.belongsTo(TableOrder, { foreignKey: "currentOrderId", as: "currentOrder" });
AiChat.hasMany(AiChatMessage, { foreignKey: "aiChatId", as: "messages" });
SupportChat.hasMany(SupportChatMessage, { foreignKey: "supportChatId", as: "messages" });
ServiceRequest.belongsTo(RestaurantTable, { foreignKey: "tableId", as: "table" });
ServiceRequest.belongsTo(TableOrder, { foreignKey: "tableOrderId", as: "tableOrder" });
ServiceRequest.belongsTo(User, { foreignKey: "handledBy", as: "handler" });

export const rdsModels = {
    User,
    Category,
    SubCategory,
    Product,
    RestaurantTable,
    Customer,
    Booking,
    BookingPreOrderItem,
    TableOrder,
    TableOrderItem,
    Voucher,
    Payment,
    LoyaltyTransaction,
    AiChat,
    AiChatMessage,
    SupportChat,
    SupportChatMessage,
    ServiceRequest,
    ProductCategory,
    ProductSubCategory,
    SubCategoryCategory,
    VoucherProduct,
    VoucherCategory,
    VoucherUser,
};

export default rdsModels;
