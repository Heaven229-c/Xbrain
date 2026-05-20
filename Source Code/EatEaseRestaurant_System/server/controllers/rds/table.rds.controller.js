import bcryptjs from "bcryptjs";
import { Op } from "sequelize";
import { rdsModels } from "../../rds/index.js";
import { toPlain, toPlainList } from "../../rds/serializers.js";
import { generateTableQRCode } from "../../utils/qrCodeGenerator.js";

const { RestaurantTable, User } = rdsModels;

const validStatuses = ["available", "occupied", "reserved", "maintenance"];

function serializeTable(record) {
    return toPlain(record);
}

export async function createTableController(request, response) {
    try {
        const { tableNumber, capacity, status, location, description } = request.body;

        if (!tableNumber) {
            return response.status(400).json({ message: "Vui lÃ²ng nháº­p sá»‘ bÃ n", error: true, success: false });
        }

        if (!capacity || capacity < 1) {
            return response.status(400).json({ message: "Sá»©c chá»©a pháº£i lá»›n hÆ¡n 0", error: true, success: false });
        }

        const normalizedTableNumber = tableNumber.toUpperCase();
        const existingTable = await RestaurantTable.findOne({ where: { tableNumber: normalizedTableNumber } });
        if (existingTable) {
            return response.status(400).json({ message: "Sá»‘ bÃ n Ä‘Ã£ tá»“n táº¡i", error: true, success: false });
        }

        const savedTable = await RestaurantTable.create({
            tableNumber: normalizedTableNumber,
            capacity,
            status: status || "available",
            location: location || "",
            description: description || "",
        });

        let qrWarning = null;
        try {
            const tableEmail = `table_${tableNumber.toLowerCase()}@internal.restaurant.com`;
            const randomPassword = Math.random().toString(36).slice(-12);
            const salt = await bcryptjs.genSalt(10);
            const hashPassword = await bcryptjs.hash(randomPassword, salt);

            const savedUser = await User.create({
                name: `BÃ n ${normalizedTableNumber}`,
                email: tableEmail,
                password: hashPassword,
                role: "TABLE",
                linkedTableId: savedTable.id,
                verifyEmail: true,
                status: "Active",
            });

            const { token, qrCodeImage } = await generateTableQRCode(savedTable.id, savedTable.tableNumber);

            await savedTable.update({
                tableAccountId: savedUser.id,
                qrCodeToken: token,
                qrCode: qrCodeImage,
            });
        } catch (qrError) {
            console.error("[Table:RDS] QR generation error:", qrError.message);
            qrWarning = qrError.message;
        }

        return response.status(201).json({
            message: "Táº¡o bÃ n thÃ nh cÃ´ng",
            data: serializeTable(savedTable),
            error: false,
            success: true,
            ...(qrWarning && { qrWarning: `Táº¡o bÃ n OK nhÆ°ng QR tháº¥t báº¡i: ${qrWarning}` }),
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function getAllTablesController(request, response) {
    try {
        const tables = await RestaurantTable.findAll({ order: [["createdAt", "DESC"]] });

        return response.status(200).json({
            message: "Láº¥y danh sÃ¡ch bÃ n thÃ nh cÃ´ng",
            data: toPlainList(tables),
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function getTableByIdController(request, response) {
    try {
        const { id } = request.params;
        const table = await RestaurantTable.findByPk(id);

        if (!table) {
            return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y bÃ n", error: true, success: false });
        }

        return response.status(200).json({
            message: "Láº¥y thÃ´ng tin bÃ n thÃ nh cÃ´ng",
            data: serializeTable(table),
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function updateTableController(request, response) {
    try {
        const { _id, tableNumber, capacity, status, location, description } = request.body;

        if (!_id) {
            return response.status(400).json({ message: "Vui lÃ²ng cung cáº¥p ID bÃ n", error: true, success: false });
        }

        const table = await RestaurantTable.findByPk(_id);
        if (!table) {
            return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y bÃ n", error: true, success: false });
        }

        if (tableNumber && tableNumber.toUpperCase() !== table.tableNumber) {
            const existingTable = await RestaurantTable.findOne({
                where: {
                    tableNumber: tableNumber.toUpperCase(),
                    id: { [Op.ne]: _id },
                },
            });

            if (existingTable) {
                return response.status(400).json({ message: "Sá»‘ bÃ n Ä‘Ã£ tá»“n táº¡i", error: true, success: false });
            }
        }

        const updateData = {};
        if (tableNumber) updateData.tableNumber = tableNumber.toUpperCase();
        if (capacity) updateData.capacity = capacity;
        if (status) updateData.status = status;
        if (location !== undefined) updateData.location = location;
        if (description !== undefined) updateData.description = description;

        await table.update(updateData);

        return response.status(200).json({
            message: "Cáº­p nháº­t bÃ n thÃ nh cÃ´ng",
            data: serializeTable(table),
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function deleteTableController(request, response) {
    try {
        const { _id } = request.body;

        if (!_id) {
            return response.status(400).json({ message: "Vui lÃ²ng cung cáº¥p ID bÃ n", error: true, success: false });
        }

        const table = await RestaurantTable.findByPk(_id);
        if (!table) {
            return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y bÃ n", error: true, success: false });
        }

        if (table.tableAccountId) {
            try {
                await User.destroy({ where: { id: table.tableAccountId } });
                console.log(`Deleted table account: ${table.tableAccountId}`);
            } catch (error) {
                console.error("Error deleting table account:", error);
            }
        }

        await table.destroy();

        return response.status(200).json({
            message: "XÃ³a bÃ n thÃ nh cÃ´ng",
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function updateTableStatusController(request, response) {
    try {
        const { _id, status } = request.body;

        if (!_id || !status) {
            return response.status(400).json({
                message: "Vui lÃ²ng cung cáº¥p ID bÃ n vÃ  tráº¡ng thÃ¡i",
                error: true,
                success: false,
            });
        }

        if (!validStatuses.includes(status)) {
            return response.status(400).json({ message: "Tráº¡ng thÃ¡i khÃ´ng há»£p lá»‡", error: true, success: false });
        }

        const table = await RestaurantTable.findByPk(_id);
        if (!table) {
            return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y bÃ n", error: true, success: false });
        }

        await table.update({ status });

        return response.status(200).json({
            message: "Cáº­p nháº­t tráº¡ng thÃ¡i bÃ n thÃ nh cÃ´ng",
            data: serializeTable(table),
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function getAvailableTablesController(request, response) {
    try {
        const tables = await RestaurantTable.findAll({
            where: { status: "available" },
            order: [["tableNumber", "ASC"]],
        });

        return response.status(200).json({
            message: "Láº¥y danh sÃ¡ch bÃ n trá»‘ng thÃ nh cÃ´ng",
            data: toPlainList(tables),
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function regenerateQRController(request, response) {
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
            const tableEmail = `table_${table.tableNumber.toLowerCase()}@internal.restaurant.com`;
            const existingUser = await User.findOne({ where: { email: tableEmail } });
            if (existingUser) {
                await table.update({ tableAccountId: existingUser.id });
            } else {
                const salt = await bcryptjs.genSalt(10);
                const hashPassword = await bcryptjs.hash(Math.random().toString(36).slice(-12), salt);
                const tableUser = await User.create({
                    name: `BÃ n ${table.tableNumber}`,
                    email: tableEmail,
                    password: hashPassword,
                    role: "TABLE",
                    linkedTableId: table.id,
                    verifyEmail: true,
                    status: "Active",
                });
                await table.update({ tableAccountId: tableUser.id });
            }
        }

        const { token, qrCodeImage } = await generateTableQRCode(table.id, table.tableNumber);
        await table.update({ qrCodeToken: token, qrCode: qrCodeImage });

        return response.status(200).json({
            message: `TÃ¡i táº¡o QR cho bÃ n ${table.tableNumber} thÃ nh cÃ´ng`,
            data: {
                tableNumber: table.tableNumber,
                qrCode: qrCodeImage,
                testUrl: `${process.env.FRONTEND_URL}/table-login?token=${token}`,
            },
            error: false,
            success: true,
        });
    } catch (error) {
        console.error("[regenerateQR:RDS] Error:", error.message);
        return response.status(500).json({ message: error.message, error: true, success: false });
    }
}
