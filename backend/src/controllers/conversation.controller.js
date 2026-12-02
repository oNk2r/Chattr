import mongoose from "mongoose";
import Conversation from "../models/conversation.model.js";
import Message from "../models/message.model.js";
import User from "../models/user.model.js";
import { emitToUsers } from "../lib/socket.js";

const POPULATE_PARTICIPANTS = {
  path: "participants",
  select: "-clerkId",
};

const POPULATE_LAST_MESSAGE = {
  path: "lastMessage",
  select: "senderId text image video file status createdAt deliveredTo readBy",
};

export async function ensureDirectConversation(userAId, userBId) {
  let conversation = await Conversation.findOne({
    isGroup: false,
    participants: { $all: [userAId, userBId], $size: 2 },
  });

  if (!conversation) {
    conversation = await Conversation.create({
      isGroup: false,
      participants: [userAId, userBId],
      createdBy: userAId,
    });
  }

  // Backfill any legacy DM messages between these two users that lack conversationId
  const legacyFilter = {
    conversationId: { $exists: false },
    $or: [
      { senderId: userAId, receiverId: userBId },
      { senderId: userBId, receiverId: userAId },
    ],
  };

  const hasLegacy = await Message.exists(legacyFilter);
  if (hasLegacy) {
    await Message.updateMany(legacyFilter, { $set: { conversationId: conversation._id } });
  }

  if (!conversation.lastMessage) {
    const latest = await Message.findOne({ conversationId: conversation._id }).sort({
      createdAt: -1,
    });
    if (latest) {
      conversation.lastMessage = latest._id;
      conversation.lastMessageAt = latest.createdAt;
      await conversation.save();
    }
  }

  return conversation;
}

export async function migrateLegacyDirectMessagesForUser(userId) {
  const legacyMessages = await Message.find({
    conversationId: { $exists: false },
    $or: [{ senderId: userId }, { receiverId: userId }],
  })
    .select("senderId receiverId")
    .lean();

  if (legacyMessages.length === 0) return;

  const partnerIds = new Set();
  for (const msg of legacyMessages) {
    const partner =
      String(msg.senderId) === String(userId) ? msg.receiverId : msg.senderId;
    if (partner) partnerIds.add(String(partner));
  }

  for (const partnerId of partnerIds) {
    await ensureDirectConversation(userId, partnerId);
  }
}

export async function formatConversationForUser(conversationDoc, myId) {
  const conv = conversationDoc.toObject ? conversationDoc.toObject() : conversationDoc;
  const unreadCount = await Message.countDocuments({
    conversationId: conv._id,
    senderId: { $ne: myId },
    "readBy.userId": { $ne: myId },
  });

  return {
    ...conv,
    unreadCount,
  };
}

export async function getConversations(req, res) {
  try {
    const myId = req.user._id;
    await migrateLegacyDirectMessagesForUser(myId);

    const conversations = await Conversation.find({ participants: myId })
      .populate(POPULATE_PARTICIPANTS)
      .populate(POPULATE_LAST_MESSAGE)
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .lean();

    const convIds = conversations.map((c) => c._id);
    const unreadAgg = await Message.aggregate([
      {
        $match: {
          conversationId: { $in: convIds },
          senderId: { $ne: myId },
          "readBy.userId": { $ne: myId },
        },
      },
      {
        $group: {
          _id: "$conversationId",
          count: { $sum: 1 },
        },
      },
    ]);

    const unreadMap = new Map(unreadAgg.map((entry) => [String(entry._id), entry.count]));

    const formatted = conversations
      .filter((c) => c.isGroup || (c.participants && c.participants.length >= 2))
      .map((c) => ({
        ...c,
        unreadCount: unreadMap.get(String(c._id)) || 0,
      }));

    res.status(200).json(formatted);
  } catch (error) {
    console.error("Error in getConversations:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function getOrCreateDirectConversation(req, res) {
  try {
    const { userId } = req.params;
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    if (String(userId) === String(myId)) {
      return res.status(400).json({ message: "Cannot create a direct chat with yourself" });
    }

    const targetUser = await User.findById(userId).select("-clerkId");
    if (!targetUser) {
      return res.status(404).json({ message: "User not found" });
    }

    const conversation = await ensureDirectConversation(myId, userId);
    const populated = await Conversation.findById(conversation._id)
      .populate(POPULATE_PARTICIPANTS)
      .populate(POPULATE_LAST_MESSAGE);

    const formatted = await formatConversationForUser(populated, myId);
    res.status(200).json(formatted);
  } catch (error) {
    console.error("Error in getOrCreateDirectConversation:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function createGroupConversation(req, res) {
  try {
    const myId = req.user._id;
    const rawName = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const participantIds = Array.isArray(req.body?.participantIds) ? req.body.participantIds : [];

    if (!rawName) {
      return res.status(400).json({ message: "Group name is required" });
    }
    if (rawName.length > 80) {
      return res.status(400).json({ message: "Group name must be 80 characters or fewer" });
    }

    const uniqueOtherIds = Array.from(
      new Set(
        participantIds
          .map((id) => String(id))
          .filter((id) => mongoose.Types.ObjectId.isValid(id) && id !== String(myId)),
      ),
    );

    if (uniqueOtherIds.length < 1) {
      return res.status(400).json({ message: "Select at least one other member" });
    }

    const validUsers = await User.find({ _id: { $in: uniqueOtherIds } }).select("_id");
    if (validUsers.length === 0) {
      return res.status(400).json({ message: "No valid members selected" });
    }

    const allParticipants = [myId, ...validUsers.map((u) => u._id)];

    const group = await Conversation.create({
      isGroup: true,
      name: rawName,
      participants: allParticipants,
      admins: [myId],
      createdBy: myId,
      lastMessageAt: new Date(),
    });

    const populated = await Conversation.findById(group._id)
      .populate(POPULATE_PARTICIPANTS)
      .populate(POPULATE_LAST_MESSAGE)
      .lean();

    const formatted = { ...populated, unreadCount: 0 };

    emitToUsers(allParticipants, "conversation:created", formatted, myId);

    res.status(201).json(formatted);
  } catch (error) {
    console.error("Error in createGroupConversation:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function updateGroupConversation(req, res) {
  try {
    const { id } = req.params;
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid conversation ID" });
    }

    const conversation = await Conversation.findOne({
      _id: id,
      isGroup: true,
      participants: myId,
    });

    if (!conversation) {
      return res.status(404).json({ message: "Group conversation not found" });
    }

    const isAdmin = conversation.admins.some((a) => String(a) === String(myId));
    if (!isAdmin) {
      return res.status(403).json({ message: "Only group admins can update group settings" });
    }

    const { name, addParticipantIds, removeParticipantId } = req.body || {};

    if (typeof name === "string") {
      const trimmed = name.trim();
      if (!trimmed) {
        return res.status(400).json({ message: "Group name cannot be empty" });
      }
      conversation.name = trimmed.slice(0, 80);
    }

    if (Array.isArray(addParticipantIds) && addParticipantIds.length > 0) {
      const validIds = addParticipantIds.filter((uid) => mongoose.Types.ObjectId.isValid(uid));
      const existingSet = new Set(conversation.participants.map(String));
      const usersToAdd = await User.find({
        _id: { $in: validIds.filter((uid) => !existingSet.has(String(uid))) },
      }).select("_id");

      for (const u of usersToAdd) {
        conversation.participants.push(u._id);
      }
    }

    let removedUserId = null;
    if (removeParticipantId && mongoose.Types.ObjectId.isValid(removeParticipantId)) {
      if (String(removeParticipantId) === String(myId)) {
        return res.status(400).json({ message: "Use leave group to remove yourself" });
      }
      conversation.participants = conversation.participants.filter(
        (p) => String(p) !== String(removeParticipantId),
      );
      conversation.admins = conversation.admins.filter(
        (a) => String(a) !== String(removeParticipantId),
      );
      removedUserId = String(removeParticipantId);
    }

    await conversation.save();

    const populated = await Conversation.findById(conversation._id)
      .populate(POPULATE_PARTICIPANTS)
      .populate(POPULATE_LAST_MESSAGE)
      .lean();

    const formatted = { ...populated, unreadCount: 0 };

    emitToUsers(
      conversation.participants,
      "conversation:updated",
      formatted,
    );

    if (removedUserId) {
      emitToUsers([removedUserId], "conversation:removed", { conversationId: String(conversation._id) });
    }

    res.status(200).json(formatted);
  } catch (error) {
    console.error("Error in updateGroupConversation:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function leaveGroupConversation(req, res) {
  try {
    const { id } = req.params;
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid conversation ID" });
    }

    const conversation = await Conversation.findOne({
      _id: id,
      isGroup: true,
      participants: myId,
    });

    if (!conversation) {
      return res.status(404).json({ message: "Group conversation not found" });
    }

    conversation.participants = conversation.participants.filter(
      (p) => String(p) !== String(myId),
    );
    conversation.admins = conversation.admins.filter((a) => String(a) !== String(myId));

    if (conversation.participants.length === 0) {
      await Message.deleteMany({ conversationId: conversation._id });
      await Conversation.findByIdAndDelete(conversation._id);
      return res.status(200).json({ conversationId: String(id), deleted: true });
    }

    if (conversation.admins.length === 0) {
      conversation.admins.push(conversation.participants[0]);
    }

    await conversation.save();

    const populated = await Conversation.findById(conversation._id)
      .populate(POPULATE_PARTICIPANTS)
      .populate(POPULATE_LAST_MESSAGE)
      .lean();

    emitToUsers(conversation.participants, "conversation:updated", {
      ...populated,
      unreadCount: 0,
    });
    emitToUsers([myId], "conversation:removed", { conversationId: String(id) });

    res.status(200).json({ conversationId: String(id), left: true });
  } catch (error) {
    console.error("Error in leaveGroupConversation:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}
