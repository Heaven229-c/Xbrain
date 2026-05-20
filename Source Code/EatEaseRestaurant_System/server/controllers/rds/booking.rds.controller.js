import { Op } from "sequelize";
import sendEmail from "../../config/sendEmail.js";
import { rdsModels, sequelize } from "../../rds/index.js";
import { toPlain } from "../../rds/serializers.js";
import bookingEmailTemplate from "../../utils/bookingEmailTemplate.js";

const { Booking, BookingPreOrderItem, RestaurantTable, User } = rdsModels;

function toDateOnly(value) {
    if (!value) return null;
    return new Date(value).toISOString().slice(0, 10);
}

function sanitizePreOrderItems(items) {
    return Array.isArray(items)
        ? items.filter((item) => item.productId && item.name && Number(item.price) > 0 && Number(item.quantity) > 0)
        : [];
}

function calculateDeposit(numberOfGuests, preOrderItems) {
    const preOrderTotal = preOrderItems.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0);
    const guestDeposit = Number(numberOfGuests) >= 5 ? Number(numberOfGuests) * 50000 : 0;
    const preOrderDeposit = preOrderTotal * 0.3;
    return {
        preOrderTotal,
        depositAmount: Math.round(guestDeposit + preOrderDeposit),
    };
}

function serializeBooking(record) {
    const booking = toPlain(record);
    if (!booking) return null;

    booking.tableId = booking.table ? { _id: booking.table.id, ...booking.table } : booking.tableId;
    booking.userId = booking.user ? { _id: booking.user.id, ...booking.user } : booking.userId;
    booking.preOrderItems = (booking.preOrderItems || []).map((item) => ({ _id: item.id, ...item }));

    delete booking.table;
    delete booking.user;

    return booking;
}

function bookingIncludes() {
    return [
        { model: RestaurantTable, as: "table", attributes: ["id", "tableNumber", "capacity", "location"], required: false },
        { model: User, as: "user", attributes: ["id", "name", "email"], required: false },
        { model: BookingPreOrderItem, as: "preOrderItems", required: false },
    ];
}

async function findBooking(id) {
    return Booking.findByPk(id, { include: bookingIncludes() });
}

async function sendBookingEmail({ email, subject, booking }) {
    if (!email) return;
    try {
        await sendEmail({
            sendTo: email,
            subject,
            html: bookingEmailTemplate(booking),
        });
    } catch (error) {
        console.error("[Booking:RDS] Email failed:", error.message);
    }
}

export async function createBookingController(request, response) {
    try {
        const {
            customerName,
            phone,
            email,
            tableId,
            numberOfGuests,
            bookingDate,
            bookingTime,
            specialRequests,
            userId,
            createdBy,
            preOrderItems,
        } = request.body;

        if (!customerName || !phone || !tableId || !numberOfGuests || !bookingDate || !bookingTime) {
            return response.status(400).json({
                message: "Vui lÃ²ng Ä‘iá»n Ä‘áº§y Ä‘á»§ thÃ´ng tin báº¯t buá»™c",
                error: true,
                success: false,
            });
        }

        const table = await RestaurantTable.findByPk(tableId);
        if (!table) {
            return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y bÃ n", error: true, success: false });
        }

        if (Number(numberOfGuests) > Number(table.capacity)) {
            return response.status(400).json({
                message: `BÃ n chá»‰ chá»©a tá»‘i Ä‘a ${table.capacity} ngÆ°á»i`,
                error: true,
                success: false,
            });
        }

        const selectedDate = toDateOnly(bookingDate);
        const today = toDateOnly(new Date());
        if (selectedDate < today) {
            return response.status(400).json({
                message: "KhÃ´ng thá»ƒ Ä‘áº·t bÃ n cho ngÃ y trong quÃ¡ khá»©",
                error: true,
                success: false,
            });
        }

        const existingBooking = await Booking.findOne({
            where: {
                tableId,
                bookingDate: selectedDate,
                bookingTime,
                status: { [Op.in]: ["pending", "confirmed"] },
            },
        });

        if (existingBooking) {
            return response.status(400).json({
                message: "BÃ n nÃ y Ä‘Ã£ Ä‘Æ°á»£c Ä‘áº·t cho thá»i gian nÃ y",
                error: true,
                success: false,
            });
        }

        const sanitizedPreOrder = sanitizePreOrderItems(preOrderItems);
        const { preOrderTotal, depositAmount } = calculateDeposit(numberOfGuests, sanitizedPreOrder);

        const booking = await sequelize.transaction(async (transaction) => {
            const created = await Booking.create({
                customerName,
                phone,
                email: email || "",
                tableId,
                numberOfGuests,
                bookingDate: selectedDate,
                bookingTime,
                specialRequests: specialRequests || "",
                userId: userId || null,
                createdBy: createdBy || "customer",
                status: "pending",
                depositAmount,
                depositPaid: false,
                hasPreOrder: sanitizedPreOrder.length > 0,
                preOrderTotal,
                depositRequired: depositAmount > 0,
                depositStatus: depositAmount > 0 ? "pending" : "not_required",
            }, { transaction });

            await BookingPreOrderItem.bulkCreate(
                sanitizedPreOrder.map((item) => ({
                    bookingId: created.id,
                    productId: item.productId,
                    name: item.name,
                    price: item.price,
                    quantity: item.quantity,
                    image: item.image || "",
                })),
                { transaction },
            );

            return created;
        });

        const populated = await findBooking(booking.id);
        const payload = serializeBooking(populated);

        await sendBookingEmail({
            email,
            subject: "XÃ¡c nháº­n yÃªu cáº§u Ä‘áº·t bÃ n - EatEase Restaurant",
            booking: payload,
        });

        return response.status(201).json({
            message: "Äáº·t bÃ n thÃ nh cÃ´ng",
            data: payload,
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function getAllBookingsController(request, response) {
    try {
        const bookings = await Booking.findAll({
            include: bookingIncludes(),
            order: [["createdAt", "DESC"]],
        });

        return response.status(200).json({
            message: "Láº¥y danh sÃ¡ch Ä‘áº·t bÃ n thÃ nh cÃ´ng",
            data: bookings.map(serializeBooking),
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function getBookingByIdController(request, response) {
    try {
        const booking = await findBooking(request.params.id);
        if (!booking) {
            return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y Ä‘áº·t bÃ n", error: true, success: false });
        }

        return response.status(200).json({
            message: "Láº¥y thÃ´ng tin Ä‘áº·t bÃ n thÃ nh cÃ´ng",
            data: serializeBooking(booking),
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function updateBookingController(request, response) {
    try {
        const { _id, customerName, phone, email, numberOfGuests, specialRequests } = request.body;

        if (!_id) {
            return response.status(400).json({ message: "Vui lÃ²ng cung cáº¥p ID Ä‘áº·t bÃ n", error: true, success: false });
        }

        const booking = await Booking.findByPk(_id);
        if (!booking) {
            return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y Ä‘áº·t bÃ n", error: true, success: false });
        }

        const updateData = {};
        if (customerName) updateData.customerName = customerName;
        if (phone) updateData.phone = phone;
        if (email !== undefined) updateData.email = email;
        if (numberOfGuests) updateData.numberOfGuests = numberOfGuests;
        if (specialRequests !== undefined) updateData.specialRequests = specialRequests;

        await booking.update(updateData);
        const updated = await findBooking(_id);

        return response.status(200).json({
            message: "Cáº­p nháº­t Ä‘áº·t bÃ n thÃ nh cÃ´ng",
            data: serializeBooking(updated),
            error: false,
            success: false,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function cancelBookingController(request, response) {
    try {
        const { _id } = request.body;
        if (!_id) {
            return response.status(400).json({ message: "Vui lÃ²ng cung cáº¥p ID Ä‘áº·t bÃ n", error: true, success: false });
        }

        const booking = await Booking.findByPk(_id);
        if (!booking) {
            return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y Ä‘áº·t bÃ n", error: true, success: false });
        }

        if (booking.status === "cancelled") {
            return response.status(400).json({ message: "Äáº·t bÃ n Ä‘Ã£ bá»‹ há»§y trÆ°á»›c Ä‘Ã³", error: true, success: false });
        }

        if (booking.status === "completed") {
            return response.status(400).json({ message: "KhÃ´ng thá»ƒ há»§y Ä‘áº·t bÃ n Ä‘Ã£ hoÃ n thÃ nh", error: true, success: false });
        }

        await booking.update({
            status: "cancelled",
            cancelledBy: request.body.cancelledBy || "customer",
            cancelledAt: new Date(),
        });

        const populated = await findBooking(_id);
        const payload = serializeBooking(populated);

        await sendBookingEmail({
            email: booking.email,
            subject: "ThÃ´ng bÃ¡o há»§y Ä‘áº·t bÃ n - EatEase Restaurant",
            booking: payload,
        });

        return response.status(200).json({
            message: "Há»§y Ä‘áº·t bÃ n thÃ nh cÃ´ng",
            data: payload,
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function confirmBookingController(request, response) {
    try {
        const { _id } = request.body;
        if (!_id) {
            return response.status(400).json({ message: "Vui lÃ²ng cung cáº¥p ID Ä‘áº·t bÃ n", error: true, success: false });
        }

        const booking = await Booking.findByPk(_id);
        if (!booking) {
            return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y Ä‘áº·t bÃ n", error: true, success: false });
        }

        if (booking.status !== "pending") {
            return response.status(400).json({ message: "Chá»‰ cÃ³ thá»ƒ xÃ¡c nháº­n Ä‘áº·t bÃ n Ä‘ang chá»", error: true, success: false });
        }

        if (booking.depositRequired && booking.depositStatus !== "paid") {
            return response.status(400).json({
                message: "KhÃ¡ch hÃ ng chÆ°a thanh toÃ¡n tiá»n cá»c. KhÃ´ng thá»ƒ xÃ¡c nháº­n Ä‘áº·t bÃ n nÃ y.",
                error: true,
                success: false,
            });
        }

        await booking.update({ status: "confirmed" });
        const populated = await findBooking(_id);
        const payload = serializeBooking(populated);

        await sendBookingEmail({
            email: booking.email,
            subject: "Äáº·t bÃ n thÃ nh cÃ´ng - EatEase Restaurant",
            booking: payload,
        });

        return response.status(200).json({
            message: "XÃ¡c nháº­n Ä‘áº·t bÃ n thÃ nh cÃ´ng",
            data: payload,
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function getAvailableTablesForBookingController(request, response) {
    try {
        const { bookingDate, bookingTime, numberOfGuests } = request.body;

        if (!bookingDate || !bookingTime || !numberOfGuests) {
            return response.status(400).json({ message: "Vui lÃ²ng cung cáº¥p ngÃ y, giá» vÃ  sá»‘ ngÆ°á»i", error: true, success: false });
        }

        const selectedDate = toDateOnly(bookingDate);
        const tables = await RestaurantTable.findAll({
            where: {
                capacity: { [Op.gte]: Number(numberOfGuests) },
                status: "available",
            },
            order: [["tableNumber", "ASC"]],
        });

        const bookedTables = await Booking.findAll({
            where: {
                bookingDate: selectedDate,
                bookingTime,
                status: { [Op.in]: ["pending", "confirmed"] },
            },
            attributes: ["tableId"],
        });

        const bookedTableIds = new Set(bookedTables.map((booking) => booking.tableId));
        const availableTables = tables
            .filter((table) => !bookedTableIds.has(table.id))
            .map((table) => ({ _id: table.id, ...table.toJSON() }));

        return response.status(200).json({
            message: "Láº¥y danh sÃ¡ch bÃ n trá»‘ng thÃ nh cÃ´ng",
            data: availableTables,
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function getCustomerBookingsController(request, response) {
    try {
        const { phone, email } = request.body;
        if (!phone && !email) {
            return response.status(400).json({ message: "Vui lÃ²ng cung cáº¥p sá»‘ Ä‘iá»‡n thoáº¡i hoáº·c email", error: true, success: false });
        }

        const where = {};
        if (phone) where.phone = phone;
        if (email) where.email = email;

        const bookings = await Booking.findAll({
            where,
            include: bookingIncludes(),
            order: [["bookingDate", "DESC"], ["bookingTime", "DESC"]],
        });

        return response.status(200).json({
            message: "Láº¥y danh sÃ¡ch Ä‘áº·t bÃ n thÃ nh cÃ´ng",
            data: bookings.map(serializeBooking),
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function createBookingPaymentSession(request, response) {
    try {
        const { bookingId } = request.body;
        const booking = await Booking.findByPk(bookingId, { include: bookingIncludes() });

        if (!booking) {
            return response.status(404).json({ message: "KhÃ´ng tÃ¬m tháº¥y Ä‘áº·t bÃ n", error: true, success: false });
        }

        if (booking.depositPaid) {
            return response.status(400).json({ message: "Äáº·t bÃ n nÃ y Ä‘Ã£ Ä‘Æ°á»£c thanh toÃ¡n cá»c", error: true, success: false });
        }

        if (Number(booking.depositAmount || 0) <= 0) {
            return response.status(400).json({ message: "Äáº·t bÃ n nÃ y khÃ´ng yÃªu cáº§u Ä‘áº·t cá»c", error: true, success: false });
        }

        if (!process.env.STRIPE_SECRET_KEY) {
            return response.status(500).json({
                message: "STRIPE_SECRET_KEY is not configured",
                error: true,
                success: false,
            });
        }

        const { default: Stripe } = await import("../../config/stripe.js");
        const params = {
            submit_type: "pay",
            mode: "payment",
            payment_method_types: ["card"],
            customer_email: booking.email,
            metadata: {
                bookingId: booking.id,
                type: "booking_deposit",
            },
            line_items: [
                {
                    price_data: {
                        currency: "vnd",
                        product_data: {
                            name: `Äáº·t cá»c bÃ n cho ${booking.customerName}`,
                            description: `Äáº·t cá»c cho ${booking.numberOfGuests} ngÆ°á»i vÃ o ${new Date(booking.bookingDate).toLocaleDateString("vi-VN")} lÃºc ${booking.bookingTime}`,
                        },
                        unit_amount: Number(booking.depositAmount),
                    },
                    quantity: 1,
                },
            ],
            success_url: `${process.env.FRONTEND_URL}/booking/success?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${process.env.FRONTEND_URL}/booking/cancel`,
        };

        const session = await Stripe.checkout.sessions.create(params);
        await booking.update({ stripeDepositSessionId: session.id });

        return response.status(200).json(session);
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}

export async function getBookingReportData(request, response) {
    try {
        const { startDate, endDate } = request.query;
        const where = {};
        if (startDate || endDate) {
            where.bookingDate = {};
            if (startDate) where.bookingDate[Op.gte] = toDateOnly(startDate);
            if (endDate) where.bookingDate[Op.lte] = toDateOnly(endDate);
        }

        const bookings = await Booking.findAll({
            where,
            include: bookingIncludes(),
            order: [["bookingDate", "DESC"]],
        });

        const rows = bookings.map(serializeBooking);
        const totalBookings = rows.length;
        const cancelledBookings = rows.filter((booking) => booking.status === "cancelled").length;
        const confirmedBookings = rows.filter((booking) => booking.status === "confirmed").length;
        const pendingBookings = rows.filter((booking) => booking.status === "pending").length;
        const completedBookings = rows.filter((booking) => booking.status === "completed").length;
        const cancellationRate = totalBookings > 0 ? ((cancelledBookings / totalBookings) * 100).toFixed(2) : 0;

        const hourCounts = {};
        rows.forEach((booking) => {
            const hour = booking.bookingTime.split(":")[0];
            hourCounts[hour] = (hourCounts[hour] || 0) + 1;
        });

        const peakHours = Object.entries(hourCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([hour, count]) => ({ hour: `${hour}:00`, count }));

        const totalGuests = rows.reduce((sum, booking) => sum + Number(booking.numberOfGuests || 0), 0);
        const avgPartySize = totalBookings > 0 ? (totalGuests / totalBookings).toFixed(1) : 0;

        const bookingsByDate = {};
        rows.forEach((booking) => {
            const date = toDateOnly(booking.bookingDate);
            if (!bookingsByDate[date]) {
                bookingsByDate[date] = { date, count: 0, guests: 0 };
            }
            bookingsByDate[date].count += 1;
            bookingsByDate[date].guests += Number(booking.numberOfGuests || 0);
        });

        return response.status(200).json({
            message: "Láº¥y bÃ¡o cÃ¡o Ä‘áº·t bÃ n thÃ nh cÃ´ng",
            data: {
                summary: {
                    totalBookings,
                    confirmedBookings,
                    pendingBookings,
                    cancelledBookings,
                    completedBookings,
                    cancellationRate: parseFloat(cancellationRate),
                    avgPartySize: parseFloat(avgPartySize),
                },
                peakHours,
                bookingsByDate: Object.values(bookingsByDate).sort((a, b) => new Date(a.date) - new Date(b.date)),
                statusDistribution: {
                    pending: pendingBookings,
                    confirmed: confirmedBookings,
                    cancelled: cancelledBookings,
                    completed: completedBookings,
                },
                hourDistribution: hourCounts,
            },
            error: false,
            success: true,
        });
    } catch (error) {
        return response.status(500).json({ message: error.message || error, error: true, success: false });
    }
}
