import bcryptjs from "bcryptjs";
import jwt from "jsonwebtoken";
import { Op } from "sequelize";
import { rdsModels } from "../../rds/index.js";
import { verifyTableToken } from "../../utils/qrCodeGenerator.js";

const { RestaurantTable, TableOrder, TableOrderItem, User } = rdsModels;

function cookieOptions() {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "Lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
    };
}

function signTokens(user, table) {
    const accessToken = jwt.sign(
        { _id: user.id, role: user.role, tableId: table.id, tableNumber: table.tableNumber },
        process.env.SECRET_KEY_ACCESS_TOKEN,
        { expiresIn: "24h" },
    );
    const refreshToken = jwt.sign(
        { _id: user.id, role: user.role },
        process.env.SECRET_KEY_REFRESH_TOKEN,
        { expiresIn: "7d" },
    );
    return { accessToken, refreshToken };
}

async function finalizeCustomerTableLogin(user, tableId, response) {
    const table = await RestaurantTable.findByPk(tableId);
    if (!table) {
        return response.status(404).json({ message: "Table not found", error: true, success: false });
    }

    const activeOrder = await TableOrder.findOne({
        where: { tableId, status: { [Op.in]: ["active", "pending_payment"] } },
    });
    if (activeOrder) await activeOrder.update({ userId: user.id });

    const { accessToken, refreshToken } = signTokens(user, table);
    await user.update({ refreshToken, linkedTableId: tableId });
    response.cookie("accessToken", accessToken, cookieOptions());
    response.cookie("refreshToken", refreshToken, cookieOptions());

    return response.status(200).json({
        message: "Table session authenticated",
        data: {
            accessToken,
            user: {
                _id: user.id,
                name: user.name,
                mobile: user.mobile,
                role: user.role,
                rewardsPoint: user.rewardsPoint,
                tierPoints: user.tierPoints,
                tierLevel: user.tierLevel,
                tableId: table.id,
                tableNumber: table.tableNumber,
            },
        },
        error: false,
        success: true,
    });
}

export async function createTableAccountController(request, response) {
    try {
        const { tableId, tableNumber } = request.body;
        if (!tableId || !tableNumber) {
            return response.status(400).json({ message: "Missing tableId or tableNumber", error: true, success: false });
        }

        const table = await RestaurantTable.findByPk(tableId);
        if (!table) return response.status(404).json({ message: "Table not found", error: true, success: false });
        if (table.tableAccountId) return response.status(400).json({ message: "Table already has an account", error: true, success: false });

        const tableEmail = `table_${String(tableNumber).toLowerCase()}@internal.restaurant.com`;
        const existingUser = await User.findOne({ where: { email: tableEmail } });
        if (existingUser) {
            await table.update({ tableAccountId: existingUser.id });
            return response.status(200).json({
                message: "Existing table account linked",
                data: { userId: existingUser.id, email: tableEmail, tableNumber },
                error: false,
                success: true,
            });
        }

        const salt = await bcryptjs.genSalt(10);
        const hashPassword = await bcryptjs.hash(Math.random().toString(36).slice(-12), salt);
        const tableUser = await User.create({
            name: `Table ${tableNumber}`,
            email: tableEmail,
            password: hashPassword,
            role: "TABLE",
            linkedTableId: tableId,
            verifyEmail: true,
            status: "Active",
        });
        await table.update({ tableAccountId: tableUser.id });

        return response.status(201).json({
            message: "Table account created",
            data: { userId: tableUser.id, email: tableEmail, tableNumber },
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message, error: true, success: false });
    }
}

export async function loginViaQRController(request, response) {
    try {
        const { token } = request.body;
        if (!token) return response.status(400).json({ message: "Missing token", error: true, success: false });

        let decoded;
        try {
            decoded = verifyTableToken(token);
        } catch {
            return response.status(401).json({ message: "Invalid QR token", error: true, success: false });
        }

        const table = await RestaurantTable.findByPk(decoded.tableId);
        if (!table?.tableAccountId) {
            return response.status(404).json({ message: "Invalid table account", error: true, success: false });
        }
        const tableUser = await User.findByPk(table.tableAccountId);
        if (!tableUser) {
            return response.status(404).json({ message: "Table account not found", error: true, success: false });
        }

        const { accessToken, refreshToken } = signTokens(tableUser, table);
        await tableUser.update({ refreshToken });
        response.cookie("accessToken", accessToken, cookieOptions());
        response.cookie("refreshToken", refreshToken, cookieOptions());

        const activeOrder = await TableOrder.findOne({
            where: { tableId: table.id, status: { [Op.in]: ["active", "pending_payment"] } },
            include: [{ model: TableOrderItem, as: "items" }],
        });

        return response.status(200).json({
            message: "Login successful",
            data: {
                accessToken,
                user: {
                    _id: tableUser.id,
                    name: tableUser.name,
                    role: tableUser.role,
                    tableId: table.id,
                    tableNumber: table.tableNumber,
                },
                sessionInfo: {
                    hasActiveSession: Boolean(activeOrder),
                    activeOrderItemCount: activeOrder?.items?.length || 0,
                },
            },
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message, error: true, success: false });
    }
}

export async function quickRegisterCustomerController(request, response) {
    try {
        const { name, mobile, password, tableId } = request.body;
        if (!name || !mobile || !password || !tableId) {
            return response.status(400).json({ message: "Missing customer registration data", error: true, success: false });
        }

        const existingUser = await User.findOne({ where: { mobile } });
        if (existingUser) return response.status(400).json({ message: "Mobile already registered", error: true, success: false });

        const salt = await bcryptjs.genSalt(10);
        const hashPassword = await bcryptjs.hash(password, salt);
        const user = await User.create({
            name,
            email: `${mobile}@eatease-member.com`,
            mobile,
            password: hashPassword,
            role: "CUSTOMER",
            linkedTableId: tableId,
            status: "Active",
            verifyEmail: true,
        });

        return finalizeCustomerTableLogin(user, tableId, response);
    } catch (error) {
        return response.status(500).json({ message: error.message, error: true, success: false });
    }
}

export async function linkCustomerToTableController(request, response) {
    try {
        const { mobile, password, tableId } = request.body;
        if (!mobile || !password || !tableId) {
            return response.status(400).json({ message: "Missing login data", error: true, success: false });
        }

        const user = await User.findOne({ where: { mobile, role: "CUSTOMER" } });
        const isMatch = user?.password ? await bcryptjs.compare(password, user.password) : false;
        if (!user || !isMatch) {
            return response.status(401).json({ message: "Invalid customer credentials", error: true, success: false });
        }

        return finalizeCustomerTableLogin(user, tableId, response);
    } catch (error) {
        return response.status(500).json({ message: error.message, error: true, success: false });
    }
}

export async function getTableSessionController(request, response) {
    try {
        const user = await User.findByPk(request.userId, {
            include: [{ model: RestaurantTable, as: "linkedTable", required: false }],
        });
        if (!user) return response.status(404).json({ message: "User not found", error: true, success: false });
        if (!user.linkedTable) return response.status(400).json({ message: "User is not linked to a table", error: true, success: false });

        return response.status(200).json({
            message: "Success",
            data: {
                userId: user.id,
                userName: user.name,
                tableId: user.linkedTable.id,
                tableNumber: user.linkedTable.tableNumber,
                tableCapacity: user.linkedTable.capacity,
                tableLocation: user.linkedTable.location,
            },
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message, error: true, success: false });
    }
}

export async function logoutTableController(request, response) {
    try {
        await User.update({ refreshToken: "" }, { where: { id: request.userId } });
        response.clearCookie("accessToken");
        response.clearCookie("refreshToken");
        return response.status(200).json({ message: "Logged out", error: false, success: true });
    } catch (error) {
        return response.status(500).json({ message: error.message, error: true, success: false });
    }
}
