import { Op, fn, col } from "sequelize";
import { rdsModels } from "../../rds/index.js";

const { Booking, TableOrder } = rdsModels;

export async function getDashboardStats(req, res) {
    try {
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const todayEnd = new Date();
        todayEnd.setHours(23, 59, 59, 999);

        const [revenueTodayRow, ordersTodayCount, activeTablesCount, bookingsTodayCount, recentOrders, trendRows] = await Promise.all([
            TableOrder.findOne({
                attributes: [[fn("COALESCE", fn("SUM", col("total")), 0), "total"]],
                where: { paymentStatus: "paid", updatedAt: { [Op.between]: [todayStart, todayEnd] } },
                raw: true,
            }),
            TableOrder.count({ where: { createdAt: { [Op.between]: [todayStart, todayEnd] } } }),
            TableOrder.count({ where: { status: "active" } }),
            Booking.count({ where: { bookingDate: todayStart.toISOString().slice(0, 10), status: { [Op.in]: ["pending", "confirmed"] } } }),
            TableOrder.findAll({ where: { paymentStatus: "paid" }, order: [["updatedAt", "DESC"]], limit: 5, attributes: ["tableNumber", "total", "updatedAt", "paymentMethod"] }),
            TableOrder.findAll({
                attributes: [[fn("DATE", col("updated_at")), "_id"], [fn("SUM", col("total")), "dailyTotal"]],
                where: { paymentStatus: "paid", updatedAt: { [Op.gte]: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000) } },
                group: [fn("DATE", col("updated_at"))],
                order: [[fn("DATE", col("updated_at")), "ASC"]],
                raw: true,
            }),
        ]);

        return res.status(200).json({
            success: true,
            data: {
                summary: {
                    revenueToday: Number(revenueTodayRow?.total || 0),
                    ordersToday: ordersTodayCount,
                    activeTables: activeTablesCount,
                    bookingsToday: bookingsTodayCount,
                },
                recentOrders: recentOrders.map((row) => ({ _id: row.id, ...row.toJSON() })),
                revenueTrend: trendRows,
            },
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
}
