import { Avatar } from "@heroui/react";
import { CheckCheckIcon, CheckIcon, UsersIcon } from "lucide-react";
import { AvatarWithOnlineIndicator } from "./AvatarWithOnlineIndicator";

function ReceiptIcon({ status }) {
  if (status === "read") {
    return <CheckCheckIcon className="size-3.5 shrink-0 text-accent" aria-hidden />;
  }
  if (status === "delivered") {
    return <CheckCheckIcon className="size-3.5 shrink-0 text-muted" aria-hidden />;
  }
  return <CheckIcon className="size-3.5 shrink-0 text-muted" aria-hidden />;
}

export function ConversationRow({ item, selected, onSelect }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full cursor-pointer items-center gap-3 border-b border-border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
        selected ? "bg-accent-soft" : "hover:bg-surface/80"
      }`}
    >
      {item.isGroup ? (
        <AvatarWithOnlineIndicator isOnline={Boolean(item.isOnline)}>
          <Avatar className="size-12 shrink-0">
            {item.avatarUrl ? <Avatar.Image alt={item.name} src={item.avatarUrl} /> : null}
            <Avatar.Fallback className="bg-accent-soft text-accent text-sm font-semibold">
              <UsersIcon className="size-5" aria-hidden />
            </Avatar.Fallback>
          </Avatar>
        </AvatarWithOnlineIndicator>
      ) : (
        <AvatarWithOnlineIndicator isOnline={Boolean(item.isOnline)}>
          <Avatar className="size-12 shrink-0">
            <Avatar.Image alt={item.name} src={item.avatarUrl} />
            <Avatar.Fallback className="text-sm font-medium">{item.initials}</Avatar.Fallback>
          </Avatar>
        </AvatarWithOnlineIndicator>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-[15px] font-semibold">{item.name}</p>
          {item.timeLabel ? (
            <span
              className={`shrink-0 text-[11px] tabular-nums ${
                item.unreadCount > 0 ? "font-semibold text-accent" : "text-muted"
              }`}
            >
              {item.timeLabel}
            </span>
          ) : null}
        </div>

        <div className="mt-0.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            {item.isTyping ? (
              <p className="truncate text-xs font-medium text-accent">{item.typingLabel}</p>
            ) : (
              <>
                {item.lastMessageIsMine && item.lastMessageStatus ? (
                  <ReceiptIcon status={item.lastMessageStatus} />
                ) : null}
                <p
                  className={`truncate text-xs ${
                    item.unreadCount > 0 ? "font-medium text-foreground" : "text-muted"
                  }`}
                >
                  {item.subtitle}
                </p>
              </>
            )}
          </div>

          {item.unreadCount > 0 ? (
            <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-semibold tabular-nums text-accent-foreground">
              {item.unreadCount > 99 ? "99+" : item.unreadCount}
            </span>
          ) : null}
        </div>
      </div>
    </button>
  );
}
