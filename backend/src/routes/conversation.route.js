import express from "express";
import {
  createGroupConversation,
  getConversations,
  getOrCreateDirectConversation,
  leaveGroupConversation,
  updateGroupConversation,
} from "../controllers/conversation.controller.js";
import { protectRoute } from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(protectRoute);

router.get("/", getConversations);
router.post("/direct/:userId", getOrCreateDirectConversation);
router.post("/group", createGroupConversation);
router.patch("/:id", updateGroupConversation);
router.post("/:id/leave", leaveGroupConversation);

export default router;
