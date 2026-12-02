import { useMediaQuery } from "./useMediaQuery";
import {
  formatLastSeen,
  formatMessageTime,
  getConversationDisplay,
  getDateKey,
  getSenderId,
} from "../lib/utils";
import { useChatStore } from "../store/useChatStore";
import { useAuthStore } from "../store/useAuthStore";

export function getInitials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((namePart) => namePart[0].toUpperCase())
    .join("");
}

function mapConversationToView({ conversation, messages, authUser, onlineUsers, lastSeenMap }) {
  const display = getConversationDisplay(conversation, authUser?._id);
  const partner = display.partner;

  const onlineParticipantsCount = display.participants.filter(
    (p) => String(p._id) !== String(authUser?._id) && onlineUsers.includes(p._id),
  ).length;

  const isOnline = display.isGroup
    ? onlineParticipantsCount > 0
    : Boolean(partner?._id && onlineUsers.includes(partner._id));

  const partnerLastSeen = partner?._id
    ? lastSeenMap[partner._id] || partner.lastSeen
    : null;

  const statusText = display.isGroup
    ? `${display.participants.length} members · ${onlineParticipantsCount + 1} online`
    : isOnline
      ? "Online"
      : formatLastSeen(partnerLastSeen);

  const mappedMessages = messages.map((message) => {
    const senderId = getSenderId(message);
    const isMe = String(senderId) === String(authUser?._id);
    const senderObj =
      typeof message.senderId === "object" && message.senderId !== null
        ? message.senderId
        : display.participants.find((p) => String(p._id) === senderId);

    return {
      id: message._id,
      senderId,
      senderName: senderObj?.fullName || "Unknown",
      senderAvatar: senderObj?.profilePic || "",
      senderInitials: getInitials(senderObj?.fullName || ""),
      role: isMe ? "me" : "them",
      text: message.text || "",
      time: formatMessageTime(message.createdAt),
      createdAt: message.createdAt,
      dateKey: getDateKey(message.createdAt),
      imageUrl: message.image,
      videoUrl: message.video,
      file: message.file || null,
      status: message.status || "sent",
      deliveredTo: message.deliveredTo || [],
      readBy: message.readBy || [],
    };
  });

  return {
    id: conversation._id,
    isGroup: Boolean(conversation.isGroup),
    admins: conversation.admins || [],
    participants: display.participants,
    peer: {
      id: partner?._id || conversation._id,
      name: display.name,
      subtitle: partner?.email || "",
      statusText,
      isOnline,
      avatarUrl: display.avatarUrl,
      initials: getInitials(display.name),
    },
    messages: mappedMessages,
  };
}

export function useSelectedConversation() {
  const activeConversationId = useChatStore((state) => state.activeConversationId);
  const conversations = useChatStore((state) => state.conversations);
  const messages = useChatStore((state) => state.messages);

  const authUser = useAuthStore((state) => state.authUser);
  const onlineUsers = useAuthStore((state) => state.onlineUsers);
  const lastSeenMap = useAuthStore((state) => state.lastSeenMap);

  const isLargeScreen = useMediaQuery("(min-width: 1024px)");

  const selectedConversation = activeConversationId
    ? conversations.find((c) => c._id === activeConversationId) || null
    : null;

  const activeConversation = selectedConversation
    ? mapConversationToView({
        conversation: selectedConversation,
        messages,
        authUser,
        onlineUsers,
        lastSeenMap,
      })
    : null;

  return {
    activeConversation,
    activeConversationId,
    isLargeScreen,
  };
}
