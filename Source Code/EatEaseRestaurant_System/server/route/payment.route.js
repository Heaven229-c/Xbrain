import { Router } from 'express';
import auth from '../middleware/auth.js';
import {
    markAsPaid,
    createStripeSession,
    handleStripeWebhook,
    getPaymentDetails,
    processRefund,
    generateReceipt
} from '../controllers/payment.controller.js';
import * as rdsPaymentController from '../controllers/rds/payment.rds.controller.js';
import { isRdsMode } from '../config/databaseMode.js';

const paymentRouter = Router();
const controller = isRdsMode()
    ? rdsPaymentController
    : { markAsPaid, createStripeSession, handleStripeWebhook, getPaymentDetails, processRefund, generateReceipt };

// Webhook (no auth required)
paymentRouter.post('/stripe/webhook', controller.handleStripeWebhook);

// Protected endpoints
paymentRouter.post('/mark-paid', auth, controller.markAsPaid);
paymentRouter.post('/stripe/create-session', auth, controller.createStripeSession);
paymentRouter.get('/:paymentId', auth, controller.getPaymentDetails);
paymentRouter.post('/refund', auth, controller.processRefund);
paymentRouter.post('/generate-receipt', auth, controller.generateReceipt);

export default paymentRouter;
