import { Router } from "express";
import auth from './../middleware/auth.js';
import { admin } from '../middleware/Admin.js'
import {
    addProductController,
    deleteProductDetails,
    getProductByCategory,
    getProductByCategoryAndSubCategory,
    getProductController,
    getProductDetails,
    searchProduct,
    updateProductDetails,
    getInitialProducts,
    getDeletedProductController,
    restoreProductController,
    hardDeleteProductController
} from "../controllers/product.controller.js";
import * as rdsProductController from "../controllers/rds/product.rds.controller.js";
import { isRdsMode } from "../config/databaseMode.js";

const controller = isRdsMode()
    ? rdsProductController
    : {
        addProductController,
        deleteProductDetails,
        getProductByCategory,
        getProductByCategoryAndSubCategory,
        getProductController,
        getProductDetails,
        searchProduct,
        updateProductDetails,
        getInitialProducts,
        getDeletedProductController,
        restoreProductController,
        hardDeleteProductController,
    };

const productRouter = Router()

productRouter.post('/add-product', auth, admin, controller.addProductController)
productRouter.post('/get-product', controller.getProductController)
productRouter.post('/get-product-by-category', controller.getProductByCategory)
productRouter.post('/get-product-by-category-and-subcategory', controller.getProductByCategoryAndSubCategory)
productRouter.post('/get-product-details', controller.getProductDetails)

//update product
productRouter.put('/update-product-details', auth, admin, controller.updateProductDetails)

//delete product
productRouter.delete('/delete-product', auth, admin, controller.deleteProductDetails)

//soft delete / restore / hard delete
productRouter.post('/get-deleted-product', auth, admin, controller.getDeletedProductController)
productRouter.put('/restore-product', auth, admin, controller.restoreProductController)
productRouter.delete('/hard-delete-product', auth, admin, controller.hardDeleteProductController)

//search product
productRouter.post('/search-product', controller.searchProduct)

//get initial products
productRouter.post('/initial-products', controller.getInitialProducts)

export default productRouter
