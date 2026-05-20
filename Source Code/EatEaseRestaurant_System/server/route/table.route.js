import { Router } from "express";
import auth from "../middleware/auth.js";
import {
    createTableController,
    getAllTablesController,
    getTableByIdController,
    updateTableController,
    deleteTableController,
    updateTableStatusController,
    getAvailableTablesController,
    regenerateQRController,
} from "../controllers/table.controller.js";
import * as rdsTableController from "../controllers/rds/table.rds.controller.js";
import {
    generateQRCodeController,
    getQRCodeController,
} from "../controllers/tableQR.controller.js";
import * as rdsTableQRController from "../controllers/rds/tableQR.rds.controller.js";
import { isRdsMode } from "../config/databaseMode.js";

const controller = isRdsMode()
    ? rdsTableController
    : {
        createTableController,
        getAllTablesController,
        getTableByIdController,
        updateTableController,
        deleteTableController,
        updateTableStatusController,
        getAvailableTablesController,
        regenerateQRController,
    };

const qrController = isRdsMode()
    ? rdsTableQRController
    : {
        generateQRCodeController,
        getQRCodeController,
    };

const tableRouter = Router();

tableRouter.post("/create", auth, controller.createTableController);
tableRouter.get("/get-all", controller.getAllTablesController);
tableRouter.get("/get/:id", controller.getTableByIdController);
tableRouter.put("/update", auth, controller.updateTableController);
tableRouter.delete("/delete", auth, controller.deleteTableController);
tableRouter.patch("/update-status", auth, controller.updateTableStatusController);
tableRouter.get("/available", controller.getAvailableTablesController);

tableRouter.post("/generate-qr", auth, qrController.generateQRCodeController);
tableRouter.get("/qr/:id", qrController.getQRCodeController);
tableRouter.post("/regenerate-qr", auth, controller.regenerateQRController);

export default tableRouter;
