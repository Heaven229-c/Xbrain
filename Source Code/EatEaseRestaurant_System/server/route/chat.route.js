import { Router } from "express";
import { chatController } from "../controllers/chat.controller.js";
import { chatController as rdsChatController } from "../controllers/rds/chat.rds.controller.js";
import optionalAuth from "../middleware/optionalAuth.js";
import { isRdsMode } from "../config/databaseMode.js";

const chatRouter = Router();
const controller = isRdsMode() ? rdsChatController : chatController;

chatRouter.post("/message", optionalAuth, controller);

export default chatRouter;
