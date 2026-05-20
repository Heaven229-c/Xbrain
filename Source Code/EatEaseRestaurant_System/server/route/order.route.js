import { Router } from 'express';
import auth from '../middleware/auth.js';
import { getAllOrders, updateOrderStatus } from '../controllers/order.controller.js';
import * as rdsOrderController from '../controllers/rds/order.rds.controller.js';
import { isRdsMode } from '../config/databaseMode.js';

const orderRouter = Router();
const controller = isRdsMode() ? rdsOrderController : { getAllOrders, updateOrderStatus };

// Re-enabled for BillPage
orderRouter.get('/all-orders', auth, controller.getAllOrders);
orderRouter.put('/update-status/:orderId', auth, controller.updateOrderStatus);

// Endpoint thông báo chuyển hướng cho các route cũ khác nếu có
orderRouter.use((req, res) => {
    res.status(410).json({
        success: false,
        message: 'Endpoint này đã ngừng hoạt động. Vui lòng sử dụng /api/table-order thay thế.',
    });
});

export default orderRouter;
