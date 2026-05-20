import { Router } from "express";
import auth from "../middleware/auth.js";
import {
    createTableAccountController,
    loginViaQRController,
    getTableSessionController,
    logoutTableController,
    quickRegisterCustomerController,
    linkCustomerToTableController
} from "../controllers/tableAuth.controller.js";
import * as rdsTableAuthController from "../controllers/rds/tableAuth.rds.controller.js";
import { isRdsMode } from "../config/databaseMode.js";

const tableAuthRouter = Router();
const controller = isRdsMode()
    ? rdsTableAuthController
    : {
        createTableAccountController,
        loginViaQRController,
        getTableSessionController,
        logoutTableController,
        quickRegisterCustomerController,
        linkCustomerToTableController,
    };

// Public routes
tableAuthRouter.post('/login-qr', controller.loginViaQRController);
tableAuthRouter.post('/quick-register', controller.quickRegisterCustomerController);
tableAuthRouter.post('/link-customer', controller.linkCustomerToTableController);

// Protected routes (require authentication)
tableAuthRouter.post('/create-account', auth, controller.createTableAccountController);
tableAuthRouter.get('/session', auth, controller.getTableSessionController);
tableAuthRouter.post('/logout', auth, controller.logoutTableController);

export default tableAuthRouter;
