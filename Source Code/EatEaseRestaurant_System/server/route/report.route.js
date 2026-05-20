import { Router } from 'express';
import auth from '../middleware/auth.js';
import { admin } from '../middleware/Admin.js';
import { getDashboardStats } from '../controllers/report.controller.js';
import * as rdsReportController from '../controllers/rds/report.rds.controller.js';
import { isRdsMode } from '../config/databaseMode.js';

const reportRouter = Router();
const controller = isRdsMode() ? rdsReportController : { getDashboardStats };

reportRouter.get('/dashboard-stats', auth, admin, controller.getDashboardStats);

export default reportRouter;
