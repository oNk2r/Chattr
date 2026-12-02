import { useEffect } from "react";
import { Avatar, Button, SearchField } from "@heroui/react";
import {
  BellIcon,
  BellOffIcon,
  ChevronLeftIcon,
  LoaderIcon,
  SearchIcon,
  UsersIcon,
  Volume2Icon,
  VolumeXIcon,
  XIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import { useSelectedConversation } from "../../hooks/useSelectedConversation";
import {
  getNotificationPermission,
  requestNotificationPermission,
} from "../../lib/notifications";
import { formatConversationTime } from "../../lib/utils";
import { useAuthStore } from "../../store/useAuthStore";
import { useChatStore } from "../../store/useChatStore";
import { AppLogo } from "../AppLogo";
import { ThemePresetPicker } from "../ThemePresetPicker";
import { ThemeToggle } from "../ThemeToggle";
import { WallpaperPicker } from "../WallpaperPicker";
import { AvatarWithOnlineIndicator } from "./AvatarWithOnlineIndicator";
import { GroupInfoModal } from "./GroupInfoModal";

export function ChatHeader() {
  const isSoundEnabled = useChatStore((state) => state.isSoundEnabled);
  const isNotificationsEnabled = useChatStore((state) => state.isNotificationsEnabled);
  const isChatSearchOpen = useChatStore((state) => state.isChatSearchOpen);
  const setChatSearchOpen = useChatStore((state) => state.setChatSearchOpen);
  const setActiveConversationId = useChatStore((state) => state.setActiveConversationId);
  const setSoundEnabled = useChatStore((state) => state.setSoundEnabled);
  const setNotificationsEnabled = useChatStore((state) => state.setNotificationsEnabled);
  const typingByConversation = useChatStore((state) => state.typingByConversation);
  const searchMessagesGlobal = useChatStore((state) => state.searchMessagesGlobal);
  const messageSearchResults = useChatStore((state) => state.messageSearchResults);
  const isSearchingMessages = useChatStore((state) => state.isSearchingMessages);

  const authUser = useAuthStore((state) => state.authUser);

  const { activeConversation, activeConversationId, isLargeScreen } = useSelectedConversation();
  const messageSearchQuery = useChatStore((state) => state.messageSearchQuery);

  useEffect(() => {
    if (!isChatSearchOpen || !activeConversationId) return;
    const trimmed = messageSearchQuery.trim();
    if (!trimmed) return;
    const timer = setTimeout(() => {
      searchMessagesGlobal(trimmed, activeConversationId);
    }, 250);
    return () => clearTimeout(timer);
  }, [messageSearchQuery, isChatSearchOpen, activeConversationId, searchMessagesGlobal]);

  const typingEntries = activeConversationId
    ? Object.entries(typingByConversation[activeConversationId] || {}).filter(
        ([uid]) => String(uid) !== String(authUser?._id),
      )
    : [];

  const typingText =
    typingEntries.length === 1
      ? activeConversation?.isGroup
        ? `${typingEntries[0][1].fullName} is typing...`
        : "typing..."
      : typingEntries.length > 1
        ? `${typingEntries.length} people typing...`
        : null;

  const handleToggleNotifications = async () => {
    if (!isNotificationsEnabled) {
      const perm = getNotificationPermission();
      if (perm === "default") {
        const result = await requestNotificationPermission();
        if (result === "denied") {
          toast("Desktop notifications blocked by browser; in-app alerts remain enabled.");
        }
      }
      setNotificationsEnabled(true);
    } else {
      setNotificationsEnabled(false);
    }
  };

  return (
    <div className="sticky top-0 z-20 shrink-0 bg-background/95 backdrop-blur-md">
      <header className="flex items-center gap-1.5 border-b border-border px-2 py-2 sm:gap-2 sm:px-3">
        {activeConversation && !isLargeScreen ? (
          <Button
            variant="ghost"
            size="sm"
            isIconOnly
            className="shrink-0"
            aria-label="Back to conversations"
            title="Back to conversations"
            onPress={() => setActiveConversationId(null)}
          >
            <ChevronLeftIcon className="size-6" strokeWidth={2.25} />
          </Button>
        ) : null}

        {activeConversation ? (
          <>
            <AvatarWithOnlineIndicator isOnline={Boolean(activeConversation.peer.isOnline)}>
              <Avatar className="size-9 shrink-0">
                {activeConversation.peer.avatarUrl ? (
                  <Avatar.Image
                    alt={activeConversation.peer.name}
                    src={activeConversation.peer.avatarUrl}
                  />
                ) : null}
                <Avatar.Fallback className="text-sm font-medium">
                  {activeConversation.isGroup ? (
                    <UsersIcon className="size-4.5 text-accent" aria-hidden />
                  ) : (
                    activeConversation.peer.initials
                  )}
                </Avatar.Fallback>
              </Avatar>
            </AvatarWithOnlineIndicator>

            <div className="min-w-0 flex-1 text-left">
              <p className="truncate text-[15px] font-semibold leading-tight">
                {activeConversation.peer.name}
              </p>
              <p className="truncate text-xs text-muted">
                {typingText ? (
                  <span className="font-medium text-accent">{typingText}</span>
                ) : activeConversation.peer.isOnline && !activeConversation.isGroup ? (
                  <span className="font-medium text-success">Online</span>
                ) : (
                  activeConversation.peer.statusText
                )}
              </p>
            </div>
          </>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
            <AppLogo size={40} className="size-10 rounded-[10px]" alt="" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-muted">Select a conversation</p>
            </div>
          </div>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
          {activeConversation ? (
            <Button
              variant={isChatSearchOpen ? "secondary" : "ghost"}
              size="sm"
              isIconOnly
              aria-label="Search messages in chat"
              title="Search messages"
              onPress={() => setChatSearchOpen(!isChatSearchOpen)}
            >
              <SearchIcon className="size-4.5" aria-hidden />
            </Button>
          ) : null}

          {activeConversation?.isGroup ? <GroupInfoModal conversation={activeConversation} /> : null}

          <div className="hidden items-center gap-0.5 sm:flex sm:gap-1">
            <WallpaperPicker />
            <ThemePresetPicker />
          </div>

          <ThemeToggle />

          <Button
            variant="ghost"
            size="sm"
            isIconOnly
            className="hidden shrink-0 sm:inline-flex"
            aria-label={isNotificationsEnabled ? "Disable notifications" : "Enable notifications"}
            title={isNotificationsEnabled ? "Disable notifications" : "Enable notifications"}
            aria-pressed={isNotificationsEnabled}
            onPress={handleToggleNotifications}
          >
            {isNotificationsEnabled ? (
              <BellIcon className="size-4.5" strokeWidth={2} aria-hidden />
            ) : (
              <BellOffIcon className="size-4.5 text-muted" strokeWidth={2} aria-hidden />
            )}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            isIconOnly
            className="shrink-0"
            aria-label={isSoundEnabled ? "Mute keystroke sounds" : "Enable keystroke sounds"}
            title={isSoundEnabled ? "Mute keystroke sounds" : "Enable keystroke sounds"}
            aria-pressed={isSoundEnabled}
            onPress={() => setSoundEnabled(!isSoundEnabled)}
          >
            {isSoundEnabled ? (
              <Volume2Icon className="size-4.5" strokeWidth={2} aria-hidden />
            ) : (
              <VolumeXIcon className="size-4.5 text-muted" strokeWidth={2} aria-hidden />
            )}
          </Button>

          {activeConversation ? (
            <Button
              variant="ghost"
              size="sm"
              isIconOnly
              className="hidden shrink-0 lg:inline-flex"
              aria-label="Close chat"
              title="Close chat"
              onPress={() => setActiveConversationId(null)}
            >
              <XIcon className="size-5" strokeWidth={2} aria-hidden />
            </Button>
          ) : null}
        </div>
      </header>

      {/* Mobile compact appearance strip */}
      <div className="flex items-center justify-end gap-1 border-b border-border px-2 py-1 sm:hidden">
        <WallpaperPicker />
        <ThemePresetPicker />
        <Button
          variant="ghost"
          size="sm"
          isIconOnly
          aria-label={isNotificationsEnabled ? "Disable notifications" : "Enable notifications"}
          aria-pressed={isNotificationsEnabled}
          onPress={handleToggleNotifications}
        >
          {isNotificationsEnabled ? (
            <BellIcon className="size-4.5" aria-hidden />
          ) : (
            <BellOffIcon className="size-4.5 text-muted" aria-hidden />
          )}
        </Button>
      </div>

      {/* In-chat message search bar */}
      {isChatSearchOpen && activeConversation ? (
        <div className="border-b border-border bg-surface/60 px-3 py-2">
          <div className="flex items-center gap-2">
            <SearchField
              fullWidth
              variant="secondary"
              aria-label="Search in conversation"
              value={messageSearchQuery}
              onChange={(val) => {
                if (!val.trim()) {
                  searchMessagesGlobal("", activeConversationId);
                } else {
                  useChatStore.setState({ messageSearchQuery: val });
                }
              }}
            >
              <SearchField.Group className="rounded-xl">
                <SearchField.SearchIcon />
                <SearchField.Input placeholder="Search messages in this chat..." />
                {messageSearchQuery ? <SearchField.ClearButton /> : null}
              </SearchField.Group>
            </SearchField>
            <Button
              size="sm"
              variant="ghost"
              isIconOnly
              aria-label="Close search"
              onPress={() => setChatSearchOpen(false)}
            >
              <XIcon className="size-4" aria-hidden />
            </Button>
          </div>

          {messageSearchQuery.trim() ? (
            <div className="mt-2 max-h-48 divide-y divide-border overflow-y-auto rounded-xl border border-border bg-background">
              {isSearchingMessages ? (
                <div className="flex items-center justify-center gap-2 py-3 text-xs text-muted">
                  <LoaderIcon className="size-3.5 animate-spin text-accent" aria-hidden />
                  Searching...
                </div>
              ) : messageSearchResults.length === 0 ? (
                <p className="py-3 text-center text-xs text-muted">No matching messages.</p>
              ) : (
                messageSearchResults.map((msg) => (
                  <button
                    key={msg._id}
                    type="button"
                    onClick={() => {
                      setActiveConversationId(activeConversationId, { aroundMessageId: msg._id });
                      setChatSearchOpen(false);
                    }}
                    className="flex w-full cursor-pointer items-baseline justify-between gap-3 px-3 py-2 text-left text-xs transition-colors hover:bg-surface"
                  >
                    <p className="min-w-0 flex-1 truncate">
                      <span className="font-semibold">{msg.senderId?.fullName}: </span>
                      <span className="text-muted">
                        {msg.text || msg.file?.name || "Attachment"}
                      </span>
                    </p>
                    <span className="shrink-0 text-[10px] tabular-nums text-muted">
                      {formatConversationTime(msg.createdAt)}
                    </span>
                  </button>
                ))
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
