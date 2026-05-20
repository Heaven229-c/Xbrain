import { Router } from "express";
import auth from "../middleware/auth.js";
import {
    createBookingController,
    getAllBookingsController,
    getBookingByIdController,
    updateBookingController,
    cancelBookingController,
    confirmBookingController,
    getAvailableTablesForBookingController,
    getCustomerBookingsController,
    createBookingPaymentSession,
    getBookingReportData
} from "../controllers/booking.controller.js";
import * as rdsBookingController from "../controllers/rds/booking.rds.controller.js";
import { isRdsMode } from "../config/databaseMode.js";

const bookingRouter = Router();

const controller = isRdsMode()
    ? rdsBookingController
    : {
        createBookingController,
        getAllBookingsController,
        getBookingByIdController,
        updateBookingController,
        cancelBookingController,
        confirmBookingController,
        getAvailableTablesForBookingController,
        getCustomerBookingsController,
        createBookingPaymentSession,
        getBookingReportData,
    };

bookingRouter.post('/create', controller.createBookingController);
bookingRouter.get('/get-all', auth, controller.getAllBookingsController);
bookingRouter.get('/get/:id', controller.getBookingByIdController);
bookingRouter.put('/update', auth, controller.updateBookingController);
bookingRouter.delete('/cancel', controller.cancelBookingController);
bookingRouter.patch('/confirm', auth, controller.confirmBookingController);
bookingRouter.post('/available-tables', controller.getAvailableTablesForBookingController);
bookingRouter.post('/customer-bookings', controller.getCustomerBookingsController);
bookingRouter.post('/create-payment-session', controller.createBookingPaymentSession);


// Report route
bookingRouter.get('/report', auth, controller.getBookingReportData);

export default bookingRouter;
