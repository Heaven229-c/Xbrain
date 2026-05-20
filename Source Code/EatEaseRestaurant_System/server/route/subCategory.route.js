import { Router } from "express";
import auth from './../middleware/auth.js';
import {
    addSubCategoryController,
    deleteSubCategoryController,
    getSubCategoryController,
    updateSubCategoryController
} from "../controllers/subCategory.controller.js";
import * as rdsSubCategoryController from "../controllers/rds/subCategory.rds.controller.js";
import { isRdsMode } from "../config/databaseMode.js";

const controller = isRdsMode()
    ? rdsSubCategoryController
    : {
        addSubCategoryController,
        deleteSubCategoryController,
        getSubCategoryController,
        updateSubCategoryController,
    };

const subCategoryRouter = Router()

subCategoryRouter.post('/add-sub-category', auth, controller.addSubCategoryController)
subCategoryRouter.get('/get-sub-category', controller.getSubCategoryController)
subCategoryRouter.put('/update-sub-category', auth, controller.updateSubCategoryController)
subCategoryRouter.delete('/delete-sub-category', auth, controller.deleteSubCategoryController)

export default subCategoryRouter
