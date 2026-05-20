import { Op, fn, col, literal } from "sequelize";
import { rdsModels, sequelize } from "../../rds/index.js";
import { normalizeCategoryIds, toPlain, toPlainList } from "../../rds/serializers.js";

const {
    Category,
    Product,
    TableOrder,
    User,
    Voucher,
    VoucherCategory,
    VoucherProduct,
    VoucherUser,
} = rdsModels;

function normalizeIds(value) {
    return normalizeCategoryIds(value);
}

function serializeVoucher(record) {
    const voucher = toPlain(record);
    if (!voucher) return null;

    voucher.products = toPlainList(voucher.Products || []);
    voucher.categories = toPlainList(voucher.Categories || []);
    voucher.usersUsed = toPlainList(voucher.usersUsed || []);

    delete voucher.Products;
    delete voucher.Categories;

    return voucher;
}

function voucherIncludes() {
    return [
        { model: Product, through: { attributes: [] }, required: false },
        { model: Category, through: { attributes: [] }, required: false },
        { model: User, as: "usersUsed", through: { attributes: [] }, required: false },
    ];
}

async function replaceVoucherLinks(voucherId, { products = [], categories = [], usersUsed = [] }, transaction) {
    await Promise.all([
        VoucherProduct.destroy({ where: { voucherId }, transaction }),
        VoucherCategory.destroy({ where: { voucherId }, transaction }),
        VoucherUser.destroy({ where: { voucherId }, transaction }),
    ]);

    await Promise.all([
        VoucherProduct.bulkCreate(
            products.map((productId) => ({ voucherId, productId })),
            { ignoreDuplicates: true, transaction },
        ),
        VoucherCategory.bulkCreate(
            categories.map((categoryId) => ({ voucherId, categoryId })),
            { ignoreDuplicates: true, transaction },
        ),
        VoucherUser.bulkCreate(
            usersUsed.map((userId) => ({ voucherId, userId })),
            { ignoreDuplicates: true, transaction },
        ),
    ]);
}

async function getVoucherByCode(code) {
    return Voucher.findOne({
        where: { code: String(code || "").trim().toUpperCase() },
        include: voucherIncludes(),
    });
}

async function checkFirstTimeCustomer(userId) {
    if (!userId) return false;
    const orderCount = await TableOrder.count({
        where: {
            paymentStatus: "paid",
            [Op.or]: [
                { userId },
                { customerId: userId },
            ],
        },
    });
    return orderCount === 0;
}

function calculateActualTotal(orderAmount, cartItems = []) {
    let actualTotal = parseFloat(orderAmount);
    if (Array.isArray(cartItems) && cartItems.length > 0) {
        const calculatedTotal = cartItems.reduce((total, item) => {
            const product = item.productId || {};
            const price = product.discountPrice > 0 && product.discountPrice < product.price
                ? product.discountPrice
                : product.price;
            return total + (Number(price || 0) * (item.quantity || 1));
        }, 0);
        actualTotal = Math.min(actualTotal, calculatedTotal);
    }
    return actualTotal;
}

function calculateDiscount(voucher, orderAmount) {
    const discountValue = Number(voucher.discountValue || 0);
    const maxDiscount = voucher.maxDiscount === null ? null : Number(voucher.maxDiscount || 0);

    if (voucher.discountType === "percentage") {
        const percentageDiscount = (orderAmount * discountValue) / 100;
        return Math.round(maxDiscount ? Math.min(percentageDiscount, maxDiscount) : percentageDiscount);
    }

    if (voucher.discountType === "fixed") {
        return Math.round(Math.min(discountValue, orderAmount));
    }

    return 0;
}

function hasUsageRemaining(voucher) {
    if (voucher.usageLimit === null || voucher.usageLimit === -1) return true;
    return Number(voucher.usageCount || 0) < Number(voucher.usageLimit || 0);
}

function productMatches(voucher, productIds = []) {
    const plain = serializeVoucher(voucher);
    if (plain.applyForAllProducts) return true;
    if (!plain.products || plain.products.length === 0) return true;

    const productIdSet = new Set(productIds.map(String));
    return plain.products.some((product) => productIdSet.has(String(product.id || product._id)));
}

async function getApplicableVouchers({
    orderAmount,
    productIds = [],
    cartItems = [],
    userId,
    includeUpcoming = false,
}) {
    const currentDate = new Date();
    const actualTotal = calculateActualTotal(orderAmount, cartItems);
    const isFirstTimer = await checkFirstTimeCustomer(userId);

    const where = {
        isActive: true,
        endDate: { [Op.gte]: currentDate },
    };

    if (!includeUpcoming) {
        where.startDate = { [Op.lte]: currentDate };
    }

    const vouchers = await Voucher.findAll({
        where,
        include: voucherIncludes(),
        order: [["startDate", "ASC"]],
    });

    return vouchers.filter((voucher) => {
        const isUpcoming = new Date(voucher.startDate) > currentDate;

        if (!hasUsageRemaining(voucher)) return false;
        if (voucher.isFirstTimeCustomer && (!userId || !isFirstTimer)) return false;
        if (userId && voucher.usersUsed?.some((user) => String(user.id) === String(userId))) return false;
        if (includeUpcoming && isUpcoming) return true;
        if (actualTotal < Number(voucher.minOrderValue || 0)) return false;

        return productMatches(voucher, productIds);
    });
}

export const addVoucerController = async (req, res) => {
    try {
        const {
            code,
            name,
            description,
            discountType,
            discountValue,
            minOrderValue,
            maxDiscount,
            startDate,
            endDate,
            usageLimit,
            isActive,
            isFirstTimeCustomer,
            applyForAllProducts,
            products,
            categories,
        } = req.body;

        if (discountType === "percentage" && !maxDiscount) {
            return res.status(400).json({
                message: "Vui lÃ²ng nháº­p giáº£m giÃ¡ tá»‘i Ä‘a cho loáº¡i giáº£m giÃ¡ pháº§n trÄƒm",
                error: true,
                success: false,
            });
        }

        const normalizedCode = String(code || "").trim().toUpperCase();
        const existVoucher = await Voucher.findOne({ where: { code: normalizedCode } });
        if (existVoucher) {
            return res.status(400).json({ message: "MÃ£ giáº£m giÃ¡ Ä‘Ã£ tá»“n táº¡i", error: true, success: false });
        }

        const voucher = await sequelize.transaction(async (transaction) => {
            const created = await Voucher.create({
                code: normalizedCode,
                name,
                description: description || "",
                discountType,
                discountValue,
                minOrderValue: minOrderValue || 0,
                maxDiscount: discountType === "percentage" ? maxDiscount : null,
                startDate,
                endDate,
                usageLimit: usageLimit || null,
                isActive: isActive !== undefined ? isActive : true,
                isFirstTimeCustomer: Boolean(isFirstTimeCustomer),
                applyForAllProducts: applyForAllProducts !== undefined ? applyForAllProducts : true,
            }, { transaction });

            await replaceVoucherLinks(created.id, {
                products: created.applyForAllProducts ? [] : normalizeIds(products),
                categories: created.applyForAllProducts ? [] : normalizeIds(categories),
            }, transaction);

            return created;
        });

        const data = await Voucher.findByPk(voucher.id, { include: voucherIncludes() });

        return res.json({
            message: "ThÃªm thÃ nh cÃ´ng",
            data: serializeVoucher(data),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const getAllVoucherController = async (req, res) => {
    try {
        const data = await Voucher.findAll({
            include: voucherIncludes(),
            order: [["createdAt", "DESC"]],
        });

        return res.json({
            message: "Danh má»¥c Data",
            data: data.map(serializeVoucher),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const updateVoucherController = async (req, res) => {
    try {
        const {
            _id,
            code,
            name,
            description,
            discountType,
            discountValue,
            minOrderValue,
            maxDiscount,
            startDate,
            endDate,
            usageLimit,
            isActive,
            isFirstTimeCustomer,
            applyForAllProducts,
            products,
            categories,
        } = req.body;

        const voucher = await Voucher.findByPk(_id);
        if (!voucher) {
            return res.status(400).json({ message: "KhÃ´ng tÃ¬m tháº¥y _id", error: true, success: false });
        }

        await sequelize.transaction(async (transaction) => {
            await voucher.update({
                code: code ? String(code).trim().toUpperCase() : voucher.code,
                name,
                description,
                discountType,
                discountValue,
                minOrderValue,
                maxDiscount,
                startDate,
                endDate,
                usageLimit,
                isActive,
                isFirstTimeCustomer: Boolean(isFirstTimeCustomer),
                applyForAllProducts,
            }, { transaction });

            await replaceVoucherLinks(_id, {
                products: applyForAllProducts ? [] : normalizeIds(products),
                categories: applyForAllProducts ? [] : normalizeIds(categories),
            }, transaction);
        });

        const updated = await Voucher.findByPk(_id, { include: voucherIncludes() });

        return res.json({
            message: "Cáº­p nháº­t thÃ nh cÃ´ng",
            data: serializeVoucher(updated),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const deleteVoucherController = async (req, res) => {
    try {
        const { _id } = req.body;
        const voucher = await Voucher.findByPk(_id);

        if (!voucher) {
            return res.json({ message: "XÃ³a thÃ nh cÃ´ng", data: null, error: false, success: true });
        }

        await sequelize.transaction(async (transaction) => {
            await replaceVoucherLinks(_id, {}, transaction);
            await voucher.destroy({ transaction });
        });

        return res.json({
            message: "XÃ³a thÃ nh cÃ´ng",
            data: serializeVoucher(voucher),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const bulkDeleteVouchersController = async (req, res) => {
    try {
        const { voucherIds } = req.body;
        if (!voucherIds || !Array.isArray(voucherIds) || voucherIds.length === 0) {
            return res.status(400).json({ message: "Danh sÃ¡ch voucher khÃ´ng há»£p lá»‡", error: true, success: false });
        }

        const deletedCount = await sequelize.transaction(async (transaction) => {
            await VoucherProduct.destroy({ where: { voucherId: { [Op.in]: voucherIds } }, transaction });
            await VoucherCategory.destroy({ where: { voucherId: { [Op.in]: voucherIds } }, transaction });
            await VoucherUser.destroy({ where: { voucherId: { [Op.in]: voucherIds } }, transaction });
            return Voucher.destroy({ where: { id: { [Op.in]: voucherIds } }, transaction });
        });

        if (deletedCount === 0) {
            return res.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y mÃ£ giáº£m giÃ¡ Ä‘á»ƒ xÃ³a", error: true, success: false });
        }

        return res.status(200).json({
            message: `ÄÃ£ xÃ³a thÃ nh cÃ´ng ${deletedCount} mÃ£ giáº£m giÃ¡`,
            data: { deletedCount },
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message || "ÄÃ£ xáº£y ra lá»—i khi xÃ³a mÃ£ giáº£m giÃ¡",
            error: true,
            success: false,
        });
    }
};

export const getAvailableVouchersController = async (req, res) => {
    try {
        const { orderAmount, productIds = [], cartItems = [], userId } = req.body;
        if (orderAmount === undefined || orderAmount === null) {
            return res.status(400).json({
                message: "Vui lÃ²ng cung cáº¥p tá»•ng giÃ¡ trá»‹ Ä‘Æ¡n hÃ ng",
                error: true,
                success: false,
            });
        }

        const vouchers = await getApplicableVouchers({
            orderAmount,
            productIds,
            cartItems,
            userId,
            includeUpcoming: true,
        });

        const now = new Date();
        const formattedVouchers = vouchers.map((voucher) => {
            const isUpcoming = new Date(voucher.startDate) > now;
            const isActive = !isUpcoming && new Date(voucher.endDate) > now;
            const discount = Number(voucher.discountValue || 0);
            const maxDiscount = voucher.maxDiscount === null ? null : Number(voucher.maxDiscount || 0);

            return {
                id: voucher.id,
                code: voucher.code,
                name: voucher.name,
                description: voucher.description,
                minOrder: Number(voucher.minOrderValue || 0),
                discount,
                discountType: voucher.discountType,
                startDate: voucher.startDate,
                expiryDate: new Date(voucher.endDate).toLocaleDateString("vi-VN"),
                isFreeShipping: false,
                isFirstTimeCustomer: voucher.isFirstTimeCustomer,
                maxDiscount,
                isActive,
                isUpcoming,
                availableFrom: isUpcoming ? new Date(voucher.startDate).toLocaleDateString("vi-VN") : null,
                discountText: voucher.discountType === "percentage"
                    ? `Giáº£m ${discount}% (Tá»‘i Ä‘a ${new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(maxDiscount || 0)})`
                    : `Giáº£m ${new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(discount || 0)}`,
            };
        });

        return res.json({
            message: "Danh sÃ¡ch voucher kháº£ dá»¥ng",
            data: formattedVouchers,
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const applyVoucherController = async (req, res) => {
    try {
        const { code, orderAmount, productIds = [], userId } = req.body;
        if (!code) {
            return res.status(400).json({ message: "Vui lÃ²ng nháº­p mÃ£ giáº£m giÃ¡", error: true, success: false });
        }

        const voucher = await getVoucherByCode(code);
        if (!voucher) {
            return res.status(404).json({ message: "MÃ£ giáº£m giÃ¡ khÃ´ng tá»“n táº¡i", error: true, success: false });
        }

        if (!voucher.isActive) {
            return res.status(400).json({ message: "MÃ£ giáº£m giÃ¡ Ä‘Ã£ bá»‹ vÃ´ hiá»‡u hÃ³a", error: true, success: false });
        }

        if (voucher.isFirstTimeCustomer && !(await checkFirstTimeCustomer(userId))) {
            return res.status(400).json({ message: "MÃ£ giáº£m giÃ¡ nÃ y chá»‰ dÃ nh cho khÃ¡ch hÃ ng má»›i", error: true, success: false });
        }

        const currentDate = new Date();
        if (voucher.startDate && new Date(voucher.startDate) > currentDate) {
            return res.status(400).json({ message: "MÃ£ giáº£m giÃ¡ chÆ°a Ä‘áº¿n thá»i gian Ã¡p dá»¥ng", error: true, success: false });
        }

        if (voucher.endDate && new Date(voucher.endDate) < currentDate) {
            return res.status(400).json({ message: "MÃ£ giáº£m giÃ¡ Ä‘Ã£ háº¿t háº¡n", error: true, success: false });
        }

        if (Number(orderAmount) < Number(voucher.minOrderValue || 0)) {
            return res.status(400).json({
                message: `ÄÆ¡n hÃ ng tá»‘i thiá»ƒu ${Number(voucher.minOrderValue || 0).toLocaleString()}Ä‘ Ä‘á»ƒ Ã¡p dá»¥ng mÃ£ giáº£m giÃ¡ nÃ y`,
                error: true,
                success: false,
            });
        }

        if (!hasUsageRemaining(voucher)) {
            return res.status(400).json({ message: "MÃ£ giáº£m giÃ¡ Ä‘Ã£ háº¿t sá»‘ láº§n sá»­ dá»¥ng", error: true, success: false });
        }

        if (!productMatches(voucher, productIds)) {
            return res.status(400).json({
                message: "MÃ£ giáº£m giÃ¡ khÃ´ng Ã¡p dá»¥ng cho sáº£n pháº©m trong Ä‘Æ¡n hÃ ng",
                error: true,
                success: false,
            });
        }

        const discountAmount = calculateDiscount(voucher, Number(orderAmount));

        return res.json({
            message: "Ãp dá»¥ng mÃ£ giáº£m giÃ¡ thÃ nh cÃ´ng",
            data: {
                ...serializeVoucher(voucher),
                calculatedDiscount: discountAmount,
            },
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message || "CÃ³ lá»—i xáº£y ra khi Ã¡p dá»¥ng mÃ£ giáº£m giÃ¡",
            error: true,
            success: false,
        });
    }
};

export const bulkUpdateVouchersStatusController = async (req, res) => {
    try {
        const { voucherIds, isActive } = req.body;
        if (!voucherIds || !Array.isArray(voucherIds) || voucherIds.length === 0) {
            return res.status(400).json({ message: "Danh sÃ¡ch mÃ£ giáº£m giÃ¡ khÃ´ng há»£p lá»‡", error: true, success: false });
        }

        if (typeof isActive !== "boolean") {
            return res.status(400).json({ message: "Tráº¡ng thÃ¡i khÃ´ng há»£p lá»‡", error: true, success: false });
        }

        const [modifiedCount] = await Voucher.update(
            { isActive },
            { where: { id: { [Op.in]: voucherIds } } },
        );

        if (modifiedCount === 0) {
            return res.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y mÃ£ giáº£m giÃ¡ Ä‘á»ƒ cáº­p nháº­t", error: true, success: false });
        }

        return res.status(200).json({
            message: `ÄÃ£ cáº­p nháº­t tráº¡ng thÃ¡i thÃ nh cÃ´ng cho ${modifiedCount} mÃ£ giáº£m giÃ¡`,
            data: { matchedCount: modifiedCount, modifiedCount },
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message || "ÄÃ£ xáº£y ra lá»—i khi cáº­p nháº­t tráº¡ng thÃ¡i mÃ£ giáº£m giÃ¡",
            error: true,
            success: false,
        });
    }
};

export const getBestVoucherController = async (req, res) => {
    try {
        const { orderAmount, productIds = [], cartItems = [], userId } = req.body;
        if (orderAmount === undefined || orderAmount === null) {
            return res.status(400).json({
                message: "Vui lÃ²ng cung cáº¥p tá»•ng giÃ¡ trá»‹ Ä‘Æ¡n hÃ ng",
                error: true,
                success: false,
            });
        }

        const actualTotal = calculateActualTotal(orderAmount, cartItems);
        const vouchers = await getApplicableVouchers({ orderAmount, productIds, cartItems, userId });
        const vouchersWithDiscount = vouchers
            .map((voucher) => ({
                ...serializeVoucher(voucher),
                calculatedDiscount: calculateDiscount(voucher, actualTotal),
            }))
            .sort((a, b) => b.calculatedDiscount - a.calculatedDiscount);

        const bestVoucher = vouchersWithDiscount.length > 0 ? vouchersWithDiscount[0] : null;
        const alternatives = vouchersWithDiscount.slice(1, 4).map((voucher) => ({
            voucher,
            savings: voucher.calculatedDiscount,
            reason: `Giáº£m ${voucher.calculatedDiscount.toLocaleString("vi-VN")}Ä‘`,
        }));

        return res.json({
            message: "TÃ¬m mÃ£ giáº£m giÃ¡ tá»‘t nháº¥t thÃ nh cÃ´ng",
            data: {
                bestCombination: bestVoucher ? {
                    regular: bestVoucher,
                    totalSavings: bestVoucher.calculatedDiscount,
                } : null,
                alternatives,
                currentOrderTotal: actualTotal,
            },
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message || "CÃ³ lá»—i xáº£y ra khi tÃ¬m mÃ£ giáº£m giÃ¡ tá»‘t nháº¥t",
            error: true,
            success: false,
        });
    }
};

export const getVoucherOverviewController = async (req, res) => {
    try {
        const currentDate = new Date();
        const [totalVouchers, activeVouchers, usageStats] = await Promise.all([
            Voucher.count(),
            Voucher.count({
                where: {
                    isActive: true,
                    startDate: { [Op.lte]: currentDate },
                    endDate: { [Op.gte]: currentDate },
                },
            }),
            TableOrder.findOne({
                attributes: [
                    [fn("COUNT", col("id")), "totalUsage"],
                    [fn("COALESCE", fn("SUM", col("discount")), 0), "totalSavings"],
                ],
                where: { voucherId: { [Op.ne]: null } },
                raw: true,
            }),
        ]);

        const totalUsage = Number(usageStats?.totalUsage || 0);
        const totalSavings = Number(usageStats?.totalSavings || 0);

        return res.json({
            message: "Láº¥y thá»‘ng kÃª tá»•ng quan thÃ nh cÃ´ng",
            data: {
                totalVouchers,
                activeVouchers,
                totalUsage,
                totalSavings: Math.round(totalSavings),
                avgDiscountPerOrder: totalUsage > 0 ? Math.round(totalSavings / totalUsage) : 0,
            },
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message || "CÃ³ lá»—i xáº£y ra khi láº¥y thá»‘ng kÃª",
            error: true,
            success: false,
        });
    }
};

export const getTopVouchersController = async (req, res) => {
    try {
        const limit = parseInt(req.query.limit, 10) || 5;
        const rows = await TableOrder.findAll({
            attributes: [
                "voucherId",
                [fn("COUNT", col("TableOrder.id")), "usageCount"],
                [fn("COALESCE", fn("SUM", col("discount")), 0), "totalSavings"],
            ],
            include: [{ model: Voucher, as: "voucher", attributes: ["code", "name", "discountType"], required: false }],
            where: { voucherId: { [Op.ne]: null } },
            group: ["voucherId", "voucher.id"],
            order: [[literal("usageCount"), "DESC"]],
            limit,
        });

        const vouchers = rows.map((row) => ({
            _id: row.voucherId,
            code: row.voucher?.code || "N/A",
            name: row.voucher?.name || "KhÃ´ng rÃµ",
            usageCount: Number(row.get("usageCount") || 0),
            totalSavings: Math.round(Number(row.get("totalSavings") || 0)),
            discountType: row.voucher?.discountType || "unknown",
        }));

        return res.json({
            message: "Láº¥y top vouchers thÃ nh cÃ´ng",
            data: { vouchers },
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message || "CÃ³ lá»—i xáº£y ra khi láº¥y top vouchers",
            error: true,
            success: false,
        });
    }
};

export const getUsageTrendController = async (req, res) => {
    try {
        const period = req.query.period || "7d";
        let daysAgo = 7;
        if (period === "30d") daysAgo = 30;
        else if (period === "90d") daysAgo = 90;

        const startDate = new Date();
        startDate.setDate(startDate.getDate() - daysAgo);
        startDate.setHours(0, 0, 0, 0);

        const rows = await TableOrder.findAll({
            attributes: [
                [fn("DATE", col("created_at")), "date"],
                [fn("COUNT", col("id")), "usageCount"],
                [fn("COALESCE", fn("SUM", col("discount")), 0), "totalSavings"],
            ],
            where: {
                voucherId: { [Op.ne]: null },
                createdAt: { [Op.gte]: startDate },
            },
            group: [fn("DATE", col("created_at"))],
            order: [[literal("date"), "ASC"]],
            raw: true,
        });

        const trend = rows.map((row) => ({
            date: row.date,
            usageCount: Number(row.usageCount || 0),
            totalSavings: Math.round(Number(row.totalSavings || 0)),
        }));

        return res.json({
            message: "Láº¥y xu hÆ°á»›ng sá»­ dá»¥ng thÃ nh cÃ´ng",
            data: { trend, period, daysAgo },
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message || "CÃ³ lá»—i xáº£y ra khi láº¥y xu hÆ°á»›ng",
            error: true,
            success: false,
        });
    }
};
