import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { RefreshCwIcon, UploadCloudIcon, WifiOffIcon } from "lucide-react";
import { useWallpaper } from "../context/wallpaper";
import { validateAttachmentFile } from "../lib/utils";
import { useChatStore } from "../store/useChatStore";
import { useAuthStore } from "../store/useAuthStore";
import { useSelectedConversation } from "../hooks/useSelectedConversation";
import { APP_NAME } from "../components/AppLogo";
import ChatSidebar from "../components/chat/ChatSidebar";
import { ChatHeader } from "../components/chat/ChatHeader";
import { MessageList } from "../components/chat/MessageList";
import { ChatComposer } from "../components/chat/ChatComposer";

function ChatPage() {
  const { frameStyle } = useWallpaper();

  const conversations = useChatStore((state) => state.conversations);
  const getConversations = useChatStore((state) => state.getConversations);
  const getMessages = useChatStore((state) => state.getMessages);
  const getUsers = useChatStore((state) => state.getUsers);
  const subscribeToMessages = useChatStore((state) => state.subscribeToMessages);
  const unsubscribeFromMessages = useChatStore((state) => state.unsubscribeFromMessages);
  const syncOnReconnect = useChatStore((state) => state.syncOnReconnect);
  const pruneExpiredTyping = useChatStore((state) => state.pruneExpiredTyping);
  const highlightedMessageId = useChatStore((state) => state.highlightedMessageId);

  const socket = useAuthStore((state) => state.socket);
  const connectionStatus = useAuthStore((state) => state.connectionStatus);
  const reconnectSocket = useAuthStore((state) => state.reconnectSocket);

  const { activeConversation, activeConversationId, isLargeScreen } = useSelectedConversation();

  const [pendingFileState, setPendingFileState] = useState(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isNavigatorOnline, setIsNavigatorOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const prevStatusRef = useRef(connectionStatus);

  const pendingFile =
    pendingFileState?.conversationId === activeConversationId ? pendingFileState.file : null;

  const setPendingFile = (file) => {
    setPendingFileState(file ? { conversationId: activeConversationId, file } : null);
  };

  useEffect(() => {
    getUsers();
    getConversations();
  }, [getConversations, getUsers]);

  useEffect(() => {
    if (!socket) return;

    subscribeToMessages();
    return () => unsubscribeFromMessages();
  }, [socket, subscribeToMessages, unsubscribeFromMessages]);

  useEffect(() => {
    if (!activeConversationId) return;

    getMessages(activeConversationId, { around: highlightedMessageId });
  }, [getMessages, activeConversationId, highlightedMessageId]);

  // Sync missed messages & conversations upon socket reconnect or network recovery
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = connectionStatus;

    if (connectionStatus === "connected" && (prev === "reconnecting" || prev === "disconnected")) {
      syncOnReconnect();
    }
  }, [connectionStatus, syncOnReconnect]);

  useEffect(() => {
    const handleOnline = () => {
      setIsNavigatorOnline(true);
      reconnectSocket();
      syncOnReconnect();
    };
    const handleOffline = () => setIsNavigatorOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [reconnectSocket, syncOnReconnect]);

  // Prune stale typing indicators periodically
  useEffect(() => {
    const interval = setInterval(() => pruneExpiredTyping(), 1500);
    return () => clearInterval(interval);
  }, [pruneExpiredTyping]);

  // Update browser tab title with total unread count
  useEffect(() => {
    const totalUnread = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
    document.title = totalUnread > 0 ? `(${totalUnread}) ${APP_NAME}` : `${APP_NAME} - Messaging App`;
  }, [conversations]);

  const showOfflineBanner =
    !isNavigatorOnline || connectionStatus === "reconnecting" || connectionStatus === "disconnected";

  const handleDragOver = (event) => {
    if (!activeConversation) return;
    if (event.dataTransfer?.types?.includes("Files")) {
      event.preventDefault();
      setIsDraggingFile(true);
    }
  };

  const handleDragLeave = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDraggingFile(false);
    if (!activeConversation) return;
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    const { valid, error } = validateAttachmentFile(file);
    if (!valid) {
      toast.error(error);
      return;
    }
    setPendingFile(file);
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden p-0 sm:p-3 md:p-6 lg:p-8" style={frameStyle}>
      <div className="mx-auto flex w-full max-w-6xl flex-1 overflow-hidden border-border bg-background text-foreground sm:rounded-2xl sm:border">
        <ChatSidebar />

        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`relative flex-1 flex-col overflow-hidden ${
            !isLargeScreen && !activeConversationId ? "hidden lg:flex" : "flex"
          }`}
        >
          <ChatHeader />

          {showOfflineBanner ? (
            <div className="flex items-center justify-between gap-2 border-b border-warning/30 bg-warning/15 px-3 py-1.5 text-xs text-warning-foreground">
              <span className="flex items-center gap-1.5 font-medium">
                <WifiOffIcon className="size-3.5 shrink-0" aria-hidden />
                {!isNavigatorOnline
                  ? "You are offline. Waiting for internet connection..."
                  : "Reconnecting to live updates..."}
              </span>
              <button
                type="button"
                onClick={reconnectSocket}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 font-semibold underline-offset-2 hover:underline"
              >
                <RefreshCwIcon className="size-3" aria-hidden />
                Retry
              </button>
            </div>
          ) : null}

          <MessageList />

          {activeConversation ? (
            <ChatComposer pendingFile={pendingFile} onChangePendingFile={setPendingFile} />
          ) : null}

          {isDraggingFile && activeConversation ? (
            <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-background/85 backdrop-blur-xs">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                <UploadCloudIcon className="size-7" aria-hidden />
              </div>
              <p className="text-sm font-semibold">Drop file to attach</p>
              <p className="text-xs text-muted">Images, videos, audio, or documents up to 25MB</p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
export default ChatPage;
