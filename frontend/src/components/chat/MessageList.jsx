import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDownIcon, LoaderIcon, MessageSquareHeartIcon } from "lucide-react";
import { formatMessageDateLabel } from "../../lib/utils";
import { MessageBubble } from "./MessageBubble";
import { NoConversationPlaceholder } from "./NoConversationPlaceholder";
import { useSelectedConversation } from "../../hooks/useSelectedConversation";
import { useAuthStore } from "../../store/useAuthStore";
import { useChatStore } from "../../store/useChatStore";

function MessagesLoader() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 text-sm text-muted">
      <LoaderIcon className="size-5 animate-spin text-accent" aria-hidden />
      <span>Loading messages...</span>
    </div>
  );
}

function TypingBubble({ names }) {
  const label =
    names.length === 1 ? `${names[0]} is typing` : `${names.length} people are typing`;
  return (
    <div className="mt-2 flex items-center gap-2">
      <div className="inline-flex items-center gap-1 rounded-2xl rounded-bl-md bg-surface px-3.5 py-2.5">
        <span className="size-1.5 animate-bounce rounded-full bg-muted [animation-delay:-0.3s]" />
        <span className="size-1.5 animate-bounce rounded-full bg-muted [animation-delay:-0.15s]" />
        <span className="size-1.5 animate-bounce rounded-full bg-muted" />
      </div>
      <span className="text-[11px] text-muted">{label}</span>
    </div>
  );
}

export function MessageList() {
  const { activeConversation, activeConversationId } = useSelectedConversation();
  const authUser = useAuthStore((state) => state.authUser);

  const isMessagesLoading = useChatStore((state) => state.isMessagesLoading);
  const isLoadingOlderMessages = useChatStore((state) => state.isLoadingOlderMessages);
  const hasMoreMessages = useChatStore((state) => state.hasMoreMessages);
  const loadOlderMessages = useChatStore((state) => state.loadOlderMessages);
  const highlightedMessageId = useChatStore((state) => state.highlightedMessageId);
  const clearHighlightedMessage = useChatStore((state) => state.clearHighlightedMessage);
  const typingByConversation = useChatStore((state) => state.typingByConversation);
  const markAsRead = useChatStore((state) => state.markAsRead);

  const scrollRef = useRef(null);
  const prevThreadRef = useRef(null);
  const prevLastMsgIdRef = useRef(null);
  const pendingScrollRestoreRef = useRef(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const messages = activeConversation?.messages || [];
  const lastMessageId = messages.at(-1)?.id || null;

  // Mark messages as read when returning focus to the window
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (!document.hidden && activeConversationId) {
        markAsRead(activeConversationId);
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    return () => {
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [activeConversationId, markAsRead]);

  // Preserve scroll position when prepending older messages, or auto-scroll to bottom on new messages
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !activeConversationId) return;

    if (pendingScrollRestoreRef.current) {
      const { prevHeight, prevTop } = pendingScrollRestoreRef.current;
      el.scrollTop = el.scrollHeight - prevHeight + prevTop;
      pendingScrollRestoreRef.current = null;
      return;
    }

    if (highlightedMessageId) {
      const targetEl = el.querySelector(`[data-message-id="${highlightedMessageId}"]`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
        const timer = setTimeout(() => clearHighlightedMessage(), 2200);
        prevThreadRef.current = activeConversationId;
        prevLastMsgIdRef.current = lastMessageId;
        return () => clearTimeout(timer);
      }
    }

    const threadChanged = prevThreadRef.current !== activeConversationId;
    const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    const newBottomMessage = prevLastMsgIdRef.current !== lastMessageId;

    if (threadChanged || (newBottomMessage && isNearBottom)) {
      el.scrollTop = el.scrollHeight;
    }

    prevThreadRef.current = activeConversationId;
    prevLastMsgIdRef.current = lastMessageId;
  }, [
    activeConversationId,
    lastMessageId,
    messages.length,
    highlightedMessageId,
    clearHighlightedMessage,
  ]);

  const handleScroll = async () => {
    const el = scrollRef.current;
    if (!el || !activeConversationId) return;

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 240);

    if (el.scrollTop < 80 && hasMoreMessages && !isLoadingOlderMessages) {
      pendingScrollRestoreRef.current = {
        prevHeight: el.scrollHeight,
        prevTop: el.scrollTop,
      };
      const loadedCount = await loadOlderMessages(activeConversationId);
      if (loadedCount === 0) {
        pendingScrollRestoreRef.current = null;
      }
    }
  };

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  };

  const typingNames = activeConversationId
    ? Object.entries(typingByConversation[activeConversationId] || {})
        .filter(([uid]) => String(uid) !== String(authUser?._id))
        .map(([, info]) => info.fullName)
    : [];

  if (!activeConversation) {
    return (
      <div className="relative flex flex-1 flex-col overflow-hidden">
        <NoConversationPlaceholder />
      </div>
    );
  }

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      {isMessagesLoading && messages.length === 0 ? (
        <MessagesLoader />
      ) : messages.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <MessageSquareHeartIcon className="size-7" strokeWidth={1.5} aria-hidden />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold">No messages yet</p>
            <p className="text-xs text-muted">
              Send a message below to start chatting with {activeConversation.peer.name}.
            </p>
          </div>
        </div>
      ) : (
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex flex-1 flex-col overflow-y-auto overscroll-contain px-2 py-3 sm:px-3 sm:py-4"
        >
          {isLoadingOlderMessages ? (
            <div className="mb-3 flex items-center justify-center gap-2 text-xs text-muted">
              <LoaderIcon className="size-3.5 animate-spin text-accent" aria-hidden />
              <span>Loading older messages...</span>
            </div>
          ) : !hasMoreMessages ? (
            <p className="mb-3 text-center text-[11px] text-muted">Beginning of conversation</p>
          ) : null}

          {messages.map((message, index) => {
            const prevMessage = messages[index - 1];
            const showDateDivider = !prevMessage || prevMessage.dateKey !== message.dateKey;
            const isGroupedWithPrev =
              Boolean(prevMessage) &&
              !showDateDivider &&
              prevMessage.senderId === message.senderId;
            const dateLabel = showDateDivider ? formatMessageDateLabel(message.createdAt) : "";
            const isHighlighted = highlightedMessageId === message.id;

            return (
              <div
                key={message.id}
                data-message-id={message.id}
                className={isGroupedWithPrev ? "mt-1" : "mt-3 first:mt-0"}
              >
                {showDateDivider && dateLabel ? (
                  <p className="my-3 text-center text-[11px] font-medium uppercase tracking-wide text-muted">
                    {dateLabel}
                  </p>
                ) : null}
                <MessageBubble
                  message={message}
                  isGroup={activeConversation.isGroup}
                  showSenderHeader={activeConversation.isGroup && !isGroupedWithPrev}
                  isHighlighted={isHighlighted}
                />
              </div>
            );
          })}

          {typingNames.length > 0 ? <TypingBubble names={typingNames} /> : null}
        </div>
      )}

      {showScrollBottom ? (
        <button
          type="button"
          onClick={scrollToBottom}
          aria-label="Scroll to latest messages"
          className="absolute bottom-3 right-3 z-10 flex size-9 cursor-pointer items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-lg backdrop-blur-md transition-transform hover:scale-105"
        >
          <ArrowDownIcon className="size-4" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
