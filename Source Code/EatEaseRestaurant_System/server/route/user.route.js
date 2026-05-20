import { Router } from 'express'
import {
    changePassword, forgotPasswordController, loginController,
    logoutController, refreshTokenController, registerUserController, resetPassword,
    updateUserDetails, uploadAvatar, userDetails, userPoints, verifyEmailController,
    verifyForgotPasswordOtp, verifyPassword, getCustomerAnalytics, googleLoginController, facebookLoginController,
    getAdminUsers, createAdminUser, updateAdminUser,
    getDeletedAdminUsers, softDeleteAdminUser, restoreAdminUser, hardDeleteAdminUser,
    getLoyaltyHistory
} from '../controllers/user.controller.js'
import * as rdsUserController from '../controllers/rds/user.rds.controller.js'
import { isRdsMode } from '../config/databaseMode.js'
import auth from '../middleware/auth.js'
import { admin } from '../middleware/Admin.js'
import upload from './../middleware/multer.js';

const userRouter = Router()

const controller = isRdsMode()
    ? rdsUserController
    : {
        changePassword,
        forgotPasswordController,
        loginController,
        logoutController,
        refreshTokenController,
        registerUserController,
        resetPassword,
        updateUserDetails,
        uploadAvatar,
        userDetails,
        userPoints,
        verifyEmailController,
        verifyForgotPasswordOtp,
        verifyPassword,
        getCustomerAnalytics,
        googleLoginController,
        facebookLoginController,
        getAdminUsers,
        createAdminUser,
        updateAdminUser,
        getDeletedAdminUsers,
        softDeleteAdminUser,
        restoreAdminUser,
        hardDeleteAdminUser,
        getLoyaltyHistory,
    };

userRouter.post('/register', controller.registerUserController)
userRouter.post('/verify-email', controller.verifyEmailController)
userRouter.post('/login', controller.loginController)
userRouter.post('/google-login', controller.googleLoginController)
userRouter.post('/facebook-login', controller.facebookLoginController)
userRouter.get('/logout', auth, controller.logoutController)
userRouter.put('/upload-avatar', auth, upload.single('avatar'), controller.uploadAvatar)
userRouter.put('/update-user', auth, controller.updateUserDetails)
userRouter.put('/forgot-password', controller.forgotPasswordController)
userRouter.put('/verify-forgot-password-otp', controller.verifyForgotPasswordOtp)
userRouter.put('/reset-password', controller.resetPassword)
userRouter.post('/refresh-token', controller.refreshTokenController)
userRouter.post('/verify-password', auth, controller.verifyPassword)
userRouter.put('/change-password', auth, controller.changePassword)
userRouter.get('/user-details', auth, controller.userDetails)
userRouter.get('/user-points', auth, controller.userPoints)
userRouter.get('/loyalty-history', auth, controller.getLoyaltyHistory)

// Analytics route
userRouter.get('/analytics', auth, controller.getCustomerAnalytics)

// ------- Admin Manage Users -------
userRouter.get('/admin-list', auth, admin, controller.getAdminUsers)
userRouter.post('/admin-create', auth, admin, controller.createAdminUser)
userRouter.put('/admin-update/:id', auth, admin, controller.updateAdminUser)
userRouter.get('/admin-deleted-list', auth, admin, controller.getDeletedAdminUsers)
userRouter.delete('/admin-soft-delete/:id', auth, admin, controller.softDeleteAdminUser)
userRouter.put('/admin-restore/:id', auth, admin, controller.restoreAdminUser)
userRouter.delete('/admin-hard-delete/:id', auth, admin, controller.hardDeleteAdminUser)

export default userRouter
