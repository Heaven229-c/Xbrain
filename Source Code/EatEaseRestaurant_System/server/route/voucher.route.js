import { Router } from 'express';
import auth from '../middleware/auth.js';
import {
    addVoucerController, bulkDeleteVouchersController,
    bulkUpdateVouchersStatusController, deleteVoucherController,
    getAllVoucherController, updateVoucherController,
    getAvailableVouchersController,
    applyVoucherController,
    getBestVoucherController,
    getVoucherOverviewController,
    getTopVouchersController,
    getUsageTrendController
} from '../controllers/voucher.controller.js';
import * as rdsVoucherController from '../controllers/rds/voucher.rds.controller.js';
import { isRdsMode } from '../config/databaseMode.js';

const voucherRouter = Router()

const controller = isRdsMode()
    ? rdsVoucherController
    : {
        addVoucerController,
        bulkDeleteVouchersController,
        bulkUpdateVouchersStatusController,
        deleteVoucherController,
        getAllVoucherController,
        updateVoucherController,
        getAvailableVouchersController,
        applyVoucherController,
        getBestVoucherController,
        getVoucherOverviewController,
        getTopVouchersController,
        getUsageTrendController,
    };

voucherRouter.post('/add-voucher', auth, controller.addVoucerController)
voucherRouter.get('/get-all-voucher', controller.getAllVoucherController)
voucherRouter.put('/update-voucher', auth, controller.updateVoucherController)
voucherRouter.delete('/delete-voucher', auth, controller.deleteVoucherController)
voucherRouter.delete('/bulk-delete-vouchers', auth, controller.bulkDeleteVouchersController)
voucherRouter.put('/bulk-update-vouchers-status', auth, controller.bulkUpdateVouchersStatusController)

// Get available vouchers for checkout
voucherRouter.post('/available', controller.getAvailableVouchersController)

// Apply a voucher
voucherRouter.post('/apply', controller.applyVoucherController)

// Get best voucher combination
voucherRouter.post('/best', controller.getBestVoucherController)

// Analytics routes (admin only)
voucherRouter.get('/analytics/overview', auth, controller.getVoucherOverviewController)
voucherRouter.get('/analytics/top-vouchers', auth, controller.getTopVouchersController)
voucherRouter.get('/analytics/usage-trend', auth, controller.getUsageTrendController)

export default voucherRouter
