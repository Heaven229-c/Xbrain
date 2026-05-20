import { Router } from 'express';
import auth from '../middleware/auth.js';
import {
    addItemsToTableOrder,
    getCurrentTableOrder,
    checkoutTableOrder,
    cancelTableOrder,
    getAllActiveTableOrders,
    getCashierPendingOrders,
    confirmCashierPayment,
    cancelTableOrderItem,
    handleStripeWebhook,
    verifyStripeSession,
    applyVoucherToTableOrder,
    removeVoucherFromTableOrder,
    applyRewardPointsToTableOrder,
    cancelRewardPoints,
    getUserTableOrders
} from '../controllers/tableOrder.controller.js';
import * as rdsTableOrderController from '../controllers/rds/tableOrder.rds.controller.js';
import { isRdsMode } from '../config/databaseMode.js';


const tableOrderRouter = Router();
const controller = isRdsMode()
    ? rdsTableOrderController
    : {
        addItemsToTableOrder,
        getCurrentTableOrder,
        checkoutTableOrder,
        cancelTableOrder,
        getAllActiveTableOrders,
        getCashierPendingOrders,
        confirmCashierPayment,
        cancelTableOrderItem,
        handleStripeWebhook,
        verifyStripeSession,
        applyVoucherToTableOrder,
        removeVoucherFromTableOrder,
        applyRewardPointsToTableOrder,
        cancelRewardPoints,
        getUserTableOrders,
    };

tableOrderRouter.post('/add-items', auth, controller.addItemsToTableOrder);
tableOrderRouter.get('/current', auth, controller.getCurrentTableOrder);
tableOrderRouter.post('/checkout', auth, controller.checkoutTableOrder);
tableOrderRouter.post('/cancel', auth, controller.cancelTableOrder);
tableOrderRouter.get('/all-active', auth, controller.getAllActiveTableOrders);

// Cashier payment routes
tableOrderRouter.get('/cashier-pending', auth, controller.getCashierPendingOrders);
tableOrderRouter.post('/cashier-confirm', auth, controller.confirmCashierPayment);

// Waiter cancel item
tableOrderRouter.delete('/item/:orderId/:itemId', auth, controller.cancelTableOrderItem);

// US26 – Stripe webhook (no auth – Stripe calls this directly; raw body handled in index.js)
tableOrderRouter.post('/stripe-webhook', controller.handleStripeWebhook);

// US26 – Verify stripe session (for success page)
tableOrderRouter.get('/verify-stripe-session', auth, controller.verifyStripeSession);

// PB29 – Cashier apply / remove voucher discount
tableOrderRouter.patch('/:id/apply-voucher', auth, controller.applyVoucherToTableOrder);
tableOrderRouter.patch('/:id/remove-voucher', auth, controller.removeVoucherFromTableOrder);
tableOrderRouter.patch('/:id/apply-reward-points', auth, controller.applyRewardPointsToTableOrder);
tableOrderRouter.post('/:id/cancel-reward-points', auth, controller.cancelRewardPoints);
tableOrderRouter.get('/user-orders', auth, controller.getUserTableOrders);

export default tableOrderRouter;
