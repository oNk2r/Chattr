import { create } from "zustand";
import { axiosInstance } from "../lib/axios";
import { io } from "socket.io-client";

const getSocketUrl = () => {
  const configuredUrl = import.meta.env.VITE_API_URL?.trim();
  if (configuredUrl) {
    return configuredUrl.replace(/\/api\/?$/, "").replace(/\/+$/, "");
  }

  if (import.meta.env.MODE === "development") {
    const protocol = window.location.protocol;
    const hostname = window.location.hostname;
    return `${protocol}//${hostname}:3000`;
  }
  return "/";
};
const BASE_URL = getSocketUrl();

export const useAuthStore = create((set, get) => ({
  authUser: null,
  authError: null,
  isCheckingAuth: true,
  onlineUsers: [],
  lastSeenMap: {},
  socket: null,
  connectionStatus: "disconnected", // "disconnected" | "connecting" | "connected" | "reconnecting"
  reconnectAttempts: 0,

  checkAuth: async () => {
    set({ isCheckingAuth: true, authError: null });

    try {
      const res = await axiosInstance.get("/auth/check");
      set({ authUser: res.data, authError: null });

      get().connectSocket(res.data);
    } catch (error) {
      console.error("Error in checkAuth:", error);
      set({
        authUser: null,
        authError: error.response?.data?.message || "Unable to connect to the chat server.",
      });
    } finally {
      set({ isCheckingAuth: false });
    }
  },

  clearAuth: () => {
    set({
      authUser: null,
      authError: null,
      isCheckingAuth: false,
      onlineUsers: [],
      lastSeenMap: {},
      connectionStatus: "disconnected",
      reconnectAttempts: 0,
    });
    get().disconnectSocket();
  },

  seedLastSeenFromUsers: (users = []) => {
    set((state) => {
      const nextMap = { ...state.lastSeenMap };
      for (const user of users) {
        if (user?._id && user?.lastSeen) {
          nextMap[user._id] = user.lastSeen;
        }
      }
      return { lastSeenMap: nextMap };
    });
  },

  connectSocket: (user) => {
    if (!user) return;
    const existingSocket = get().socket;
    if (existingSocket) {
      if (!existingSocket.connected) {
        set({ connectionStatus: "reconnecting" });
        existingSocket.connect();
      }
      return;
    }

    set({ connectionStatus: "connecting" });

    const socket = io(BASE_URL, {
      query: { userId: user._id },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      timeout: 10000,
    });

    set({ socket });

    socket.on("connect", () => {
      set({ connectionStatus: "connected", reconnectAttempts: 0 });
    });

    socket.on("disconnect", (reason) => {
      if (reason === "io client disconnect") {
        set({ connectionStatus: "disconnected" });
      } else {
        set({ connectionStatus: "reconnecting" });
      }
    });

    socket.on("connect_error", () => {
      set((state) => ({
        connectionStatus: "reconnecting",
        reconnectAttempts: state.reconnectAttempts + 1,
      }));
    });

    socket.io.on("reconnect_attempt", (attempt) => {
      set({ connectionStatus: "reconnecting", reconnectAttempts: attempt });
    });

    socket.io.on("reconnect", () => {
      set({ connectionStatus: "connected", reconnectAttempts: 0 });
    });

    socket.on("getOnlineUsers", (userIds) => {
      set({ onlineUsers: userIds });
    });

    socket.on("userPresenceChanged", ({ userId, isOnline, lastSeen }) => {
      set((state) => {
        const onlineSet = new Set(state.onlineUsers);
        if (isOnline) onlineSet.add(userId);
        else onlineSet.delete(userId);

        const nextLastSeenMap =
          !isOnline && lastSeen
            ? { ...state.lastSeenMap, [userId]: lastSeen }
            : state.lastSeenMap;

        return {
          onlineUsers: Array.from(onlineSet),
          lastSeenMap: nextLastSeenMap,
        };
      });
    });
  },

  reconnectSocket: () => {
    const socket = get().socket;
    const authUser = get().authUser;
    if (socket) {
      set({ connectionStatus: "reconnecting" });
      socket.connect();
    } else if (authUser) {
      get().connectSocket(authUser);
    }
  },

  disconnectSocket: () => {
    const socket = get().socket;
    if (socket) {
      socket.off("connect");
      socket.off("disconnect");
      socket.off("connect_error");
      socket.off("getOnlineUsers");
      socket.off("userPresenceChanged");
      socket.io?.off("reconnect_attempt");
      socket.io?.off("reconnect");
      socket.disconnect();
    }
    set({ socket: null, connectionStatus: "disconnected", reconnectAttempts: 0 });
  },
}));
