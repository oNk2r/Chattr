import { createElement } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import toast from "react-hot-toast";

import { axiosInstance } from "../lib/axios";
import { getConversationDisplay, getSenderId } from "../lib/utils";
import {
  playNotificationChime,
  showDesktopNotification,
} from "../lib/notifications";
import { useAuthStore } from "./useAuthStore";

function sortConversationsByRecent(list) {
  return [...list].sort((a, b) => {
    const timeA = new Date(a.lastMessageAt || a.updatedAt || 0).getTime();
    const timeB = new Date(b.lastMessageAt || b.updatedAt || 0).getTime();
    return timeB - timeA;
  });
}

function getMessagePreviewText(message) {
  if (!message) return "New message";
  if (message.text) return message.text;
  if (message.image) return "Sent a photo";
  if (message.video) return "Sent a video";
  if (message.file?.name) return `Sent ${message.file.name}`;
  return "New attachment";
}

export const useChatStore = create(
  persist(
    (set, get) => ({
      users: [],
      conversations: [],
      messages: [],
      hasMoreMessages: false,
      nextCursor: null,
      isConversationsLoading: false,
      isUsersLoading: false,
      isMessagesLoading: false,
      isLoadingOlderMessages: false,
      isSendingMessage: false,
      isSendingMedia: false,
      activeConversationId: null,
      highlightedMessageId: null,
      searchQuery: "",
      messageSearchQuery: "",
      messageSearchResults: [],
      isSearchingMessages: false,
      isChatSearchOpen: false,
      typingByConversation: {},
      sidebarTab: "chats",
      composerText: "",
      isSoundEnabled: true,
      isNotificationsEnabled: true,

      getUsers: async () => {
        set({ isUsersLoading: true });
        try {
          const res = await axiosInstance.get("/messages/users");
          set({ users: res.data });
          useAuthStore.getState().seedLastSeenFromUsers(res.data);
        } catch (error) {
          console.error("Error in getUsers:", error.message);
        } finally {
          set({ isUsersLoading: false });
        }
      },

      getConversations: async () => {
        set({ isConversationsLoading: true });
        try {
          const res = await axiosInstance.get("/conversations");
          const list = Array.isArray(res.data) ? res.data : [];
          set({ conversations: sortConversationsByRecent(list) });

          // Seed lastSeen from conversation participants
          const participants = list.flatMap((c) => c.participants || []);
          useAuthStore.getState().seedLastSeenFromUsers(participants);
        } catch (error) {
          console.error("Error in getConversations:", error.message);
        } finally {
          set({ isConversationsLoading: false });
        }
      },

      openDirectChat: async (userId, { aroundMessageId = null } = {}) => {
        if (!userId) return;

        // Check if a direct conversation with this user is already loaded
        const existing = get().conversations.find(
          (c) => !c.isGroup && c.participants?.some((p) => String(p._id) === String(userId)),
        );
        if (existing) {
          get().setActiveConversationId(existing._id, { aroundMessageId });
          set({ sidebarTab: "chats" });
          return;
        }

        try {
          const res = await axiosInstance.post(`/conversations/direct/${userId}`);
          const conv = res.data;
          set((state) => {
            const exists = state.conversations.some((c) => c._id === conv._id);
            const conversations = exists
              ? state.conversations
              : sortConversationsByRecent([conv, ...state.conversations]);
            return { conversations, sidebarTab: "chats" };
          });
          get().setActiveConversationId(conv._id, { aroundMessageId });
        } catch (error) {
          toast.error(error.response?.data?.message || "Failed to open conversation");
        }
      },

      setActiveConversationId: (activeConversationId, { aroundMessageId = null } = {}) => {
        set((state) => {
          const isSame = state.activeConversationId === activeConversationId;
          const updatedConversations = activeConversationId
            ? state.conversations.map((c) =>
                c._id === activeConversationId ? { ...c, unreadCount: 0 } : c,
              )
            : state.conversations;

          if (isSame && !aroundMessageId) {
            return { conversations: updatedConversations };
          }

          return {
            activeConversationId,
            highlightedMessageId: aroundMessageId,
            isChatSearchOpen: false,
            messageSearchQuery: "",
            messageSearchResults: [],
            conversations: updatedConversations,
            messages: isSame ? state.messages : [],
            hasMoreMessages: false,
            nextCursor: null,
            isMessagesLoading: Boolean(activeConversationId),
          };
        });

        if (activeConversationId) {
          get().markAsRead(activeConversationId);
        }
      },

      clearHighlightedMessage: () => set({ highlightedMessageId: null }),

      getMessages: async (conversationId, { around = null, silent = false } = {}) => {
        if (!conversationId) return;
        if (!silent) {
          set({ isMessagesLoading: true });
        }

        try {
          const params = new URLSearchParams({ limit: "30" });
          if (around) params.set("around", around);

          const res = await axiosInstance.get(`/messages/${conversationId}?${params.toString()}`);
          if (get().activeConversationId !== conversationId) return;

          const payload = res.data;
          const fetchedMessages = Array.isArray(payload) ? payload : payload.messages || [];

          set({
            messages: fetchedMessages,
            hasMoreMessages: Boolean(payload?.hasMore),
            nextCursor: payload?.nextCursor || null,
          });

          get().markAsRead(conversationId);
        } catch (error) {
          if (get().activeConversationId === conversationId) {
            toast.error(error.response?.data?.message || "Failed to load messages");
          }
        } finally {
          if (get().activeConversationId === conversationId) {
            set({ isMessagesLoading: false });
          }
        }
      },

      loadOlderMessages: async (conversationId) => {
        const { hasMoreMessages, nextCursor, isLoadingOlderMessages } = get();
        if (!conversationId || !hasMoreMessages || !nextCursor || isLoadingOlderMessages) {
          return 0;
        }

        set({ isLoadingOlderMessages: true });
        try {
          const params = new URLSearchParams({ limit: "30", cursor: nextCursor });
          const res = await axiosInstance.get(`/messages/${conversationId}?${params.toString()}`);
          if (get().activeConversationId !== conversationId) return 0;

          const older = res.data?.messages || [];
          set((state) => {
            const existingIds = new Set(state.messages.map((m) => m._id));
            const uniqueOlder = older.filter((m) => !existingIds.has(m._id));
            return {
              messages: [...uniqueOlder, ...state.messages],
              hasMoreMessages: Boolean(res.data?.hasMore),
              nextCursor: res.data?.nextCursor || null,
            };
          });
          return older.length;
        } catch (error) {
          toast.error(error.response?.data?.message || "Failed to load older messages");
          return 0;
        } finally {
          set({ isLoadingOlderMessages: false });
        }
      },

      sendMessagePayload: async ({ conversationId, text = "", file = null }) => {
        if (!conversationId) return false;
        const trimmedText = text.trim();
        if (!trimmedText && !file) return false;

        let body;
        if (file) {
          const formData = new FormData();
          formData.append("media", file);
          if (trimmedText) formData.append("text", trimmedText);
          body = formData;
        } else {
          body = { text: trimmedText };
        }

        const isMedia = Boolean(file);
        set(isMedia ? { isSendingMedia: true } : { isSendingMessage: true });

        try {
          const res = await axiosInstance.post(`/messages/send/${conversationId}`, body);
          const created = res.data;

          set((state) => {
            const nextConversations = sortConversationsByRecent(
              state.conversations.map((c) =>
                c._id === conversationId
                  ? {
                      ...c,
                      lastMessage: created,
                      lastMessageAt: created.createdAt,
                      unreadCount: 0,
                    }
                  : c,
              ),
            );

            if (state.activeConversationId !== conversationId) {
              return { conversations: nextConversations };
            }

            const alreadyExists = state.messages.some((m) => m._id === created._id);
            return {
              conversations: nextConversations,
              messages: alreadyExists ? state.messages : [...state.messages, created],
            };
          });

          get().emitTypingStop(conversationId);
          return true;
        } catch (error) {
          toast.error(error.response?.data?.message || "Failed to send message");
          return false;
        } finally {
          set(isMedia ? { isSendingMedia: false } : { isSendingMessage: false });
        }
      },

      sendTextMessage: async (conversationId) => {
        const messageText = get().composerText.trim();
        if (!conversationId || !messageText || get().isSendingMessage) return false;

        const didSend = await get().sendMessagePayload({ conversationId, text: messageText });
        if (didSend) {
          set({ composerText: "" });
        }
        return didSend;
      },

      sendMediaMessage: async ({ conversationId, file, text = "" }) => {
        if (!conversationId || !file || get().isSendingMedia) return false;
        const didSend = await get().sendMessagePayload({ conversationId, text, file });
        if (didSend && text.trim()) {
          set({ composerText: "" });
        }
        return didSend;
      },

      markAsRead: async (conversationId) => {
        if (!conversationId) return;
        const socket = useAuthStore.getState().socket;

        set((state) => ({
          conversations: state.conversations.map((c) =>
            c._id === conversationId ? { ...c, unreadCount: 0 } : c,
          ),
        }));

        if (socket?.connected) {
          socket.emit("messages:read", { conversationId });
        } else {
          try {
            await axiosInstance.post(`/messages/read/${conversationId}`);
          } catch {
            // Ignore transient read receipt errors
          }
        }
      },

      emitTypingStart: (conversationId) => {
        if (!conversationId) return;
        const socket = useAuthStore.getState().socket;
        if (socket?.connected) {
          socket.emit("typing:start", { conversationId });
        }
      },

      emitTypingStop: (conversationId) => {
        if (!conversationId) return;
        const socket = useAuthStore.getState().socket;
        if (socket?.connected) {
          socket.emit("typing:stop", { conversationId });
        }
      },

      createGroup: async ({ name, participantIds }) => {
        try {
          const res = await axiosInstance.post("/conversations/group", { name, participantIds });
          const group = res.data;
          set((state) => ({
            conversations: sortConversationsByRecent([
              group,
              ...state.conversations.filter((c) => c._id !== group._id),
            ]),
            sidebarTab: "chats",
          }));
          get().setActiveConversationId(group._id);
          toast.success(`Created group "${group.name}"`);
          return group;
        } catch (error) {
          toast.error(error.response?.data?.message || "Failed to create group");
          return null;
        }
      },

      updateGroup: async (conversationId, payload) => {
        try {
          const res = await axiosInstance.patch(`/conversations/${conversationId}`, payload);
          const updated = res.data;
          set((state) => ({
            conversations: state.conversations.map((c) =>
              c._id === updated._id ? { ...updated, unreadCount: c.unreadCount || 0 } : c,
            ),
          }));
          toast.success("Group updated");
          return updated;
        } catch (error) {
          toast.error(error.response?.data?.message || "Failed to update group");
          return null;
        }
      },

      leaveGroup: async (conversationId) => {
        try {
          await axiosInstance.post(`/conversations/${conversationId}/leave`);
          set((state) => ({
            conversations: state.conversations.filter((c) => c._id !== conversationId),
            activeConversationId:
              state.activeConversationId === conversationId ? null : state.activeConversationId,
            messages: state.activeConversationId === conversationId ? [] : state.messages,
          }));
          toast.success("Left group");
          return true;
        } catch (error) {
          toast.error(error.response?.data?.message || "Failed to leave group");
          return false;
        }
      },

      searchMessagesGlobal: async (query, conversationId = "") => {
        const trimmed = query.trim();
        set({ messageSearchQuery: query });
        if (!trimmed) {
          set({ messageSearchResults: [], isSearchingMessages: false });
          return [];
        }

        set({ isSearchingMessages: true });
        try {
          const params = new URLSearchParams({ q: trimmed });
          if (conversationId) params.set("conversationId", conversationId);
          const res = await axiosInstance.get(`/messages/search?${params.toString()}`);
          set({ messageSearchResults: res.data || [] });
          return res.data || [];
        } catch (error) {
          console.error("Error searching messages:", error.message);
          return [];
        } finally {
          set({ isSearchingMessages: false });
        }
      },

      syncOnReconnect: async () => {
        const activeId = get().activeConversationId;
        await Promise.all([get().getUsers(), get().getConversations()]);
        if (activeId) {
          await get().getMessages(activeId, { silent: true });
        }
      },

      subscribeToMessages: () => {
        const socket = useAuthStore.getState().socket;
        if (!socket) return;

        socket.off("newMessage");
        socket.off("message:status");
        socket.off("typing:update");
        socket.off("conversation:created");
        socket.off("conversation:updated");
        socket.off("conversation:removed");

        socket.on("newMessage", (newMessage) => {
          const authUserId = useAuthStore.getState().authUser?._id;
          const convId = String(newMessage.conversationId || "");
          const senderId = getSenderId(newMessage);
          const isFromMe = authUserId && senderId === String(authUserId);
          const activeId = get().activeConversationId;
          const isViewingActive = Boolean(activeId && convId === String(activeId) && !document.hidden);

          // Clear typing state for sender
          if (convId && senderId) {
            set((state) => {
              const convTyping = { ...(state.typingByConversation[convId] || {}) };
              delete convTyping[senderId];
              return {
                typingByConversation: {
                  ...state.typingByConversation,
                  [convId]: convTyping,
                },
              };
            });
          }

          const existingConv = get().conversations.find((c) => c._id === convId);
          if (!existingConv) {
            get().getConversations();
          } else {
            set((state) => ({
              conversations: sortConversationsByRecent(
                state.conversations.map((c) => {
                  if (c._id !== convId) return c;
                  const nextUnread =
                    isFromMe || isViewingActive ? 0 : (c.unreadCount || 0) + 1;
                  return {
                    ...c,
                    lastMessage: newMessage,
                    lastMessageAt: newMessage.createdAt,
                    unreadCount: nextUnread,
                  };
                }),
              ),
            }));
          }

          if (activeId && convId === String(activeId)) {
            set((state) => {
              const alreadyExists = state.messages.some((m) => m._id === newMessage._id);
              if (alreadyExists) return state;
              return { messages: [...state.messages, newMessage] };
            });

            if (!isFromMe && !document.hidden) {
              get().markAsRead(convId);
            }
          }

          // Notifications for incoming messages from others
          if (!isFromMe && (!activeId || convId !== String(activeId) || document.hidden)) {
            const { isNotificationsEnabled, isSoundEnabled } = get();
            const senderName = newMessage.senderId?.fullName || "New message";
            const display = existingConv ? getConversationDisplay(existingConv, authUserId) : null;
            const title = display?.isGroup ? `${senderName} in ${display.name}` : senderName;
            const body = getMessagePreviewText(newMessage);

            if (isSoundEnabled && isNotificationsEnabled) {
              playNotificationChime();
            }

            if (isNotificationsEnabled) {
              if (document.hidden) {
                showDesktopNotification({
                  title,
                  body,
                  icon: newMessage.senderId?.profilePic || display?.avatarUrl,
                  tag: convId,
                  onClick: () => get().setActiveConversationId(convId),
                });
              } else {
                toast(
                  (t) =>
                    createElement(
                      "button",
                      {
                        type: "button",
                        className: "flex max-w-xs cursor-pointer flex-col text-left",
                        onClick: () => {
                          get().setActiveConversationId(convId);
                          toast.dismiss(t.id);
                        },
                      },
                      createElement(
                        "span",
                        { className: "truncate text-xs font-semibold text-foreground" },
                        title,
                      ),
                      createElement(
                        "span",
                        { className: "truncate text-xs text-muted" },
                        body,
                      ),
                    ),
                  { duration: 3500 },
                );
              }
            }
          }
        });

        socket.on("message:status", ({ conversationId, messageIds, status, userId, at }) => {
          const idSet = new Set((messageIds || []).map(String));
          set((state) => {
            const updateMsg = (msg) => {
              if (!msg || !idSet.has(String(msg._id))) return msg;
              const nextStatus =
                status === "read" || msg.status === "read" ? "read" : status || msg.status;
              const nextDelivered = Array.isArray(msg.deliveredTo) ? [...msg.deliveredTo] : [];
              const nextRead = Array.isArray(msg.readBy) ? [...msg.readBy] : [];

              if (
                userId &&
                !nextDelivered.some((entry) => String(entry.userId) === String(userId))
              ) {
                nextDelivered.push({ userId, at });
              }
              if (
                status === "read" &&
                userId &&
                !nextRead.some((entry) => String(entry.userId) === String(userId))
              ) {
                nextRead.push({ userId, at });
              }

              return {
                ...msg,
                status: nextStatus,
                deliveredTo: nextDelivered,
                readBy: nextRead,
              };
            };

            const nextMessages =
              state.activeConversationId === conversationId
                ? state.messages.map(updateMsg)
                : state.messages;

            const nextConversations = state.conversations.map((c) => {
              if (c._id !== conversationId || !c.lastMessage) return c;
              return { ...c, lastMessage: updateMsg(c.lastMessage) };
            });

            return {
              messages: nextMessages,
              conversations: nextConversations,
            };
          });
        });

        socket.on("typing:update", ({ conversationId, userId, fullName, isTyping }) => {
          if (!conversationId || !userId) return;
          set((state) => {
            const convTyping = { ...(state.typingByConversation[conversationId] || {}) };
            if (isTyping) {
              convTyping[userId] = { fullName: fullName || "Someone", expiresAt: Date.now() + 4000 };
            } else {
              delete convTyping[userId];
            }
            return {
              typingByConversation: {
                ...state.typingByConversation,
                [conversationId]: convTyping,
              },
            };
          });
        });

        socket.on("conversation:created", (conv) => {
          set((state) => {
            if (state.conversations.some((c) => c._id === conv._id)) return state;
            return { conversations: sortConversationsByRecent([conv, ...state.conversations]) };
          });
        });

        socket.on("conversation:updated", (updated) => {
          set((state) => ({
            conversations: state.conversations.map((c) =>
              c._id === updated._id ? { ...updated, unreadCount: c.unreadCount || 0 } : c,
            ),
          }));
        });

        socket.on("conversation:removed", ({ conversationId }) => {
          set((state) => ({
            conversations: state.conversations.filter((c) => c._id !== conversationId),
            activeConversationId:
              state.activeConversationId === conversationId ? null : state.activeConversationId,
            messages: state.activeConversationId === conversationId ? [] : state.messages,
          }));
        });
      },

      unsubscribeFromMessages: () => {
        const socket = useAuthStore.getState().socket;
        socket?.off("newMessage");
        socket?.off("message:status");
        socket?.off("typing:update");
        socket?.off("conversation:created");
        socket?.off("conversation:updated");
        socket?.off("conversation:removed");
      },

      pruneExpiredTyping: () => {
        const now = Date.now();
        set((state) => {
          let changed = false;
          const next = {};
          for (const [convId, usersMap] of Object.entries(state.typingByConversation)) {
            const filtered = {};
            for (const [uid, info] of Object.entries(usersMap)) {
              if (info.expiresAt > now) {
                filtered[uid] = info;
              } else {
                changed = true;
              }
            }
            if (Object.keys(filtered).length > 0) {
              next[convId] = filtered;
            }
          }
          return changed ? { typingByConversation: next } : state;
        });
      },

      setSearchQuery: (searchQuery) => set({ searchQuery }),
      setChatSearchOpen: (isChatSearchOpen) =>
        set({
          isChatSearchOpen,
          ...(isChatSearchOpen ? {} : { messageSearchQuery: "", messageSearchResults: [] }),
        }),
      setSidebarTab: (sidebarTab) => set({ sidebarTab }),
      setComposerText: (composerText) => set({ composerText }),
      setSoundEnabled: (isSoundEnabled) => set({ isSoundEnabled }),
      setNotificationsEnabled: (isNotificationsEnabled) => set({ isNotificationsEnabled }),
    }),
    {
      name: "chattr-storage",
      partialize: (state) => ({
        isSoundEnabled: state.isSoundEnabled,
        isNotificationsEnabled: state.isNotificationsEnabled,
      }),
    },
  ),
);
