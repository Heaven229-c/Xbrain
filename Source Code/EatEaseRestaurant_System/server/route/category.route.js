import { Router } from "express";
import auth from "../middleware/auth.js";
import {
    addCategoryController,
    deleteCategoryController,
    getCategoryController,
    updateCategoryController,
    getDeletedCategoriesController,
    restoreCategoryController,
    hardDeleteCategoryController
} from "../controllers/category.controller.js";
import * as rdsCategoryController from "../controllers/rds/category.rds.controller.js";
import { isRdsMode } from "../config/databaseMode.js";

const controller = isRdsMode()
    ? rdsCategoryController
    : {
        addCategoryController,
        deleteCategoryController,
        getCategoryController,
        updateCategoryController,
        getDeletedCategoriesController,
        restoreCategoryController,
        hardDeleteCategoryController,
    };

const categoryRouter = Router()

categoryRouter.post('/add-category', auth, controller.addCategoryController)
categoryRouter.get('/get-category', controller.getCategoryController)
categoryRouter.put('/update-category', auth, controller.updateCategoryController)
categoryRouter.delete('/delete-category', auth, controller.deleteCategoryController)

// New routes for soft delete functionality
categoryRouter.get('/get-deleted-categories', auth, controller.getDeletedCategoriesController)
categoryRouter.put('/restore-category', auth, controller.restoreCategoryController)
categoryRouter.delete('/hard-delete-category', auth, controller.hardDeleteCategoryController)

export default categoryRouter
