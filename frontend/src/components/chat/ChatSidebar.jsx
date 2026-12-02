import { useEffect } from "react";
import { UserButton } from "@clerk/react";
import { Button, SearchField, Tabs } from "@heroui/react";
import { LoaderIcon, MessageSquareIcon, SearchIcon, UsersIcon } from "lucide-react";
import { getInitials, useSelectedConversation } from "../../hooks/useSelectedConversation";
import {
  formatConversationTime,
  getConversationDisplay,
  getSenderId,
} from "../../lib/utils";
import { useAuthStore } from "../../store/useAuthStore";
import { useChatStore } from "../../store/useChatStore";
import { APP_NAME, AppLogo } from "../AppLogo";
import { ConversationRow } from "./ConversationRow";
import { CreateGroupModal } from "./CreateGroupModal";

function formatLastMessageSubtitle(conversation, authUserId) {
  const last = conversation.lastMessage;
  if (!last) {
    return conversation.isGroup
      ? `${conversation.participants?.length || 0} members`
      : "No messages yet";
  }

  const isMine = authUserId && getSenderId(last) === String(authUserId);
  const prefix = isMine ? "You: " : "";

  if (last.text) return `${prefix}${last.text}`;
  if (last.image) return `${prefix}Photo`;
  if (last.video) return `${prefix}Video`;
  if (last.file?.name) return `${prefix}${last.file.name}`;
  return "Attachment";
}

function mapConversationForRow(conversation, onlineUsers, authUserId, typingUsersMap) {
  const display = getConversationDisplay(conversation, authUserId);
  const isOnline = display.isGroup
    ? display.participants.some(
        (p) => String(p._id) !== String(authUserId) && onlineUsers.includes(p._id),
      )
    : Boolean(display.partner?._id && onlineUsers.includes(display.partner._id));

  const typingEntries = Object.entries(typingUsersMap || {}).filter(
    ([uid]) => String(uid) !== String(authUserId),
  );
  const isTyping = typingEntries.length > 0;
  const typingLabel =
    typingEntries.length === 1
      ? display.isGroup
        ? `${typingEntries[0][1].fullName} is typing...`
        : "typing..."
      : `${typingEntries.length} people typing...`;

  const last = conversation.lastMessage;
  const lastMessageIsMine = Boolean(last && authUserId && getSenderId(last) === String(authUserId));

  return {
    id: conversation._id,
    isGroup: display.isGroup,
    name: display.name,
    avatarUrl: display.avatarUrl,
    initials: getInitials(display.name),
    isOnline,
    isTyping,
    typingLabel,
    subtitle: formatLastMessageSubtitle(conversation, authUserId),
    timeLabel: formatConversationTime(conversation.lastMessageAt || last?.createdAt),
    unreadCount: conversation.unreadCount || 0,
    lastMessageIsMine,
    lastMessageStatus: last?.status || null,
  };
}

function mapUserForRow(user, onlineUsers) {
  return {
    id: user._id,
    isGroup: false,
    name: user.fullName,
    avatarUrl: user.profilePic,
    initials: getInitials(user.fullName),
    isOnline: onlineUsers.includes(user._id),
    subtitle: user.email || "",
    timeLabel: "",
    unreadCount: 0,
  };
}

function SidebarSkeleton() {
  return (
    <div className="divide-y divide-border" aria-busy="true" aria-label="Loading">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-center gap-3 px-3 py-2.5">
          <div className="size-12 shrink-0 animate-pulse rounded-full bg-surface" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-3/5 animate-pulse rounded-md bg-surface" />
            <div className="h-3 w-4/5 animate-pulse rounded-md bg-surface" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ChatSidebar() {
  const conversations = useChatStore((state) => state.conversations);
  const users = useChatStore((state) => state.users);
  const isConversationsLoading = useChatStore((state) => state.isConversationsLoading);
  const isUsersLoading = useChatStore((state) => state.isUsersLoading);
  const typingByConversation = useChatStore((state) => state.typingByConversation);

  const searchQuery = useChatStore((state) => state.searchQuery);
  const setSearchQuery = useChatStore((state) => state.setSearchQuery);
  const messageSearchResults = useChatStore((state) => state.messageSearchResults);
  const isSearchingMessages = useChatStore((state) => state.isSearchingMessages);
  const searchMessagesGlobal = useChatStore((state) => state.searchMessagesGlobal);

  const sidebarTab = useChatStore((state) => state.sidebarTab);
  const setSidebarTab = useChatStore((state) => state.setSidebarTab);

  const setActiveConversationId = useChatStore((state) => state.setActiveConversationId);
  const openDirectChat = useChatStore((state) => state.openDirectChat);

  const authUser = useAuthStore((state) => state.authUser);
  const onlineUsers = useAuthStore((state) => state.onlineUsers);

  const { activeConversationId, isLargeScreen } = useSelectedConversation();

  const normalizedSearchQuery = searchQuery.trim().toLowerCase();

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      searchMessagesGlobal("");
      return;
    }

    const timer = setTimeout(() => {
      searchMessagesGlobal(trimmed);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery, searchMessagesGlobal]);

  const conversationRows = conversations.map((c) =>
    mapConversationForRow(c, onlineUsers, authUser?._id, typingByConversation[c._id]),
  );
  const allUsersRows = users.map((u) => mapUserForRow(u, onlineUsers));

  const filteredConversations = normalizedSearchQuery
    ? conversationRows.filter((item) => item.name.toLowerCase().includes(normalizedSearchQuery))
    : conversationRows;

  const filteredUsers = normalizedSearchQuery
    ? allUsersRows.filter(
        (item) =>
          item.name.toLowerCase().includes(normalizedSearchQuery) ||
          item.subtitle.toLowerCase().includes(normalizedSearchQuery),
      )
    : allUsersRows;

  return (
    <aside
      className={`w-full shrink-0 flex-col overflow-hidden border-r border-border lg:w-80 ${
        !isLargeScreen && activeConversationId ? "hidden lg:flex" : "flex"
      }`}
    >
      <div className="shrink-0 border-b border-border px-2.5 pb-2 pt-2.5 sm:px-3 sm:pt-3">
        <div className="flex items-center gap-2 px-0.5 sm:gap-2.5">
          <AppLogo size={40} className="size-10 shrink-0 rounded-[10px]" alt="" />
          <p className="flex-1 truncate text-lg font-bold tracking-tight sm:text-[21px]">
            {APP_NAME}
          </p>
          <CreateGroupModal />
          <UserButton
            appearance={{
              elements: {
                avatarBox: "size-8",
              },
            }}
          />
        </div>
      </div>

      <Tabs
        selectedKey={sidebarTab}
        onSelectionChange={(key) => setSidebarTab(String(key))}
        variant="secondary"
        className="flex flex-1 flex-col overflow-hidden"
      >
        <div className="shrink-0 border-b border-border px-3 pb-2 pt-2">
          <SearchField
            fullWidth
            variant="secondary"
            className="w-full"
            aria-label="Search chats, people, or messages"
            value={searchQuery}
            onChange={setSearchQuery}
          >
            <SearchField.Group className="rounded-xl">
              <SearchField.SearchIcon />
              <SearchField.Input placeholder="Search chats or messages" />
              {searchQuery ? <SearchField.ClearButton /> : null}
            </SearchField.Group>
          </SearchField>
        </div>

        <Tabs.ListContainer className="shrink-0 border-b border-border px-2 pb-2 pt-1">
          <Tabs.List className="w-full gap-0.5">
            <Tabs.Tab id="chats" className="flex-1 justify-center gap-1.5">
              <MessageSquareIcon className="size-3.5 opacity-80" aria-hidden />
              Chats
            </Tabs.Tab>
            <Tabs.Tab id="users" className="flex-1 justify-center gap-1.5">
              <UsersIcon className="size-3.5 opacity-80" aria-hidden />
              People
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>

        <Tabs.Panel id="chats" className="flex-1 overflow-x-hidden overflow-y-auto outline-none">
          {isConversationsLoading && conversations.length === 0 ? (
            <SidebarSkeleton />
          ) : (
            <>
              {filteredConversations.length === 0 && !normalizedSearchQuery ? (
                <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
                  <p className="text-sm text-muted">No conversations yet.</p>
                  <Button size="sm" variant="secondary" onPress={() => setSidebarTab("users")}>
                    Browse people
                  </Button>
                </div>
              ) : null}

              {filteredConversations.map((item) => (
                <ConversationRow
                  key={item.id}
                  item={item}
                  selected={item.id === activeConversationId}
                  onSelect={() => setActiveConversationId(item.id)}
                />
              ))}

              {normalizedSearchQuery ? (
                <div className="border-t border-border">
                  <div className="flex items-center justify-between bg-surface/50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                    <span className="flex items-center gap-1.5">
                      <SearchIcon className="size-3" aria-hidden />
                      Matching messages
                    </span>
                    {isSearchingMessages ? (
                      <LoaderIcon className="size-3 animate-spin text-accent" aria-hidden />
                    ) : null}
                  </div>

                  {!isSearchingMessages && messageSearchResults.length === 0 ? (
                    <p className="px-4 py-4 text-center text-xs text-muted">
                      {filteredConversations.length === 0
                        ? "No conversations or messages match your search."
                        : "No messages match your search."}
                    </p>
                  ) : (
                    messageSearchResults.map((msg) => {
                      const conv = msg.conversationId;
                      const convId = String(conv?._id || conv || "");
                      const display = conv
                        ? getConversationDisplay(conv, authUser?._id)
                        : { name: msg.senderId?.fullName || "Chat" };
                      return (
                        <button
                          key={msg._id}
                          type="button"
                          onClick={() =>
                            setActiveConversationId(convId, { aroundMessageId: msg._id })
                          }
                          className="flex w-full cursor-pointer flex-col gap-0.5 border-b border-border px-3 py-2 text-left transition-colors hover:bg-surface/80"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="truncate text-xs font-semibold">{display.name}</span>
                            <span className="shrink-0 text-[10px] tabular-nums text-muted">
                              {formatConversationTime(msg.createdAt)}
                            </span>
                          </div>
                          <p className="truncate text-xs text-muted">
                            <span className="font-medium text-foreground/80">
                              {msg.senderId?.fullName}:{" "}
                            </span>
                            {msg.text || msg.file?.name || "Attachment"}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>
              ) : null}
            </>
          )}
        </Tabs.Panel>

        <Tabs.Panel id="users" className="flex-1 overflow-x-hidden overflow-y-auto outline-none">
          {isUsersLoading && users.length === 0 ? (
            <SidebarSkeleton />
          ) : filteredUsers.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">
              {normalizedSearchQuery ? "No people match your search." : "No other users found."}
            </p>
          ) : (
            filteredUsers.map((item) => (
              <ConversationRow
                key={item.id}
                item={item}
                selected={false}
                onSelect={() => openDirectChat(item.id)}
              />
            ))
          )}
        </Tabs.Panel>
      </Tabs>
    </aside>
  );
}
export default ChatSidebar;
