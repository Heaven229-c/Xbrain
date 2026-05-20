import { Router } from "express";
import {
    getMyConversation,
    getConversations,
    getConversationById,
    closeConversation,
    markAsRead,
} from "../controllers/supportChat.controller.js";
import * as rdsSupportChatController from "../controllers/rds/supportChat.rds.controller.js";
import auth from "../middleware/auth.js";
import { isRdsMode } from "../config/databaseMode.js";

const supportChatRouter = Router();
const controller = isRdsMode()
    ? rdsSupportChatController
    : { getMyConversation, getConversations, getConversationById, closeConversation, markAsRead };

supportChatRouter.get("/my-conversation", auth, controller.getMyConversation);
supportChatRouter.get("/conversations", auth, controller.getConversations);
supportChatRouter.get("/conversations/:id", auth, controller.getConversationById);
supportChatRouter.patch("/conversations/:id/close", auth, controller.closeConversation);
supportChatRouter.patch("/conversations/:id/read", auth, controller.markAsRead);

export default supportChatRouter;
