import { useEffect, useState } from "react";
import { Avatar } from "@heroui/react";
import {
  CheckCheckIcon,
  CheckIcon,
  DownloadIcon,
  FileIcon,
  FileTextIcon,
  MusicIcon,
  XIcon,
} from "lucide-react";
import { withTransform } from "../../lib/imagekit";
import { formatFileSize } from "../../lib/utils";
import { MessageVideo } from "./MessageVideo";

const IMAGE_TRANSFORM = "q-auto,w-640,f-auto";

function DeliveryReceipt({ message, isGroup }) {
  const status = message.status || "sent";
  const readCount = message.readBy?.length || 0;

  if (status === "read" || readCount > 0) {
    const label = isGroup && readCount > 0 ? `Read by ${readCount}` : "Read";
    return (
      <span title={label} aria-label={label} className="inline-flex items-center">
        <CheckCheckIcon className="size-3.5 text-sky-300 dark:text-sky-400" strokeWidth={2.5} />
      </span>
    );
  }

  if (status === "delivered" || (message.deliveredTo?.length || 0) > 0) {
    return (
      <span title="Delivered" aria-label="Delivered" className="inline-flex items-center">
        <CheckCheckIcon className="size-3.5 text-accent-foreground/75" strokeWidth={2.2} />
      </span>
    );
  }

  return (
    <span title="Sent" aria-label="Sent" className="inline-flex items-center">
      <CheckIcon className="size-3.5 text-accent-foreground/75" strokeWidth={2.2} />
    </span>
  );
}

function FileAttachmentCard({ file, isOwnMessage }) {
  if (!file?.url) return null;

  if (file.mimeType?.startsWith("audio/")) {
    return (
      <div className="mb-1.5 space-y-1">
        <div className="flex items-center gap-2 text-xs opacity-90">
          <MusicIcon className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate font-medium">{file.name}</span>
        </div>
        <audio src={file.url} controls preload="metadata" className="h-9 max-w-full" />
      </div>
    );
  }

  const isPdfOrDoc =
    file.mimeType?.includes("pdf") ||
    file.mimeType?.includes("word") ||
    file.mimeType?.startsWith("text/");

  return (
    <a
      href={file.url}
      target="_blank"
      rel="noopener noreferrer"
      download={file.name}
      className={`mb-1.5 flex items-center gap-2.5 rounded-xl border px-3 py-2 transition-opacity hover:opacity-90 ${
        isOwnMessage
          ? "border-white/20 bg-black/15 text-accent-foreground"
          : "border-border bg-background/70 text-foreground"
      }`}
    >
      <div
        className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
          isOwnMessage ? "bg-white/15" : "bg-accent-soft text-accent"
        }`}
      >
        {isPdfOrDoc ? (
          <FileTextIcon className="size-4.5" aria-hidden />
        ) : (
          <FileIcon className="size-4.5" aria-hidden />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold">{file.name}</p>
        <p className="text-[11px] opacity-75">{formatFileSize(file.size)}</p>
      </div>
      <DownloadIcon className="size-4 shrink-0 opacity-80" aria-hidden />
    </a>
  );
}

export function MessageBubble({
  message,
  isGroup = false,
  showSenderHeader = false,
  isHighlighted = false,
}) {
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const isOwnMessage = message.role === "me";
  const hasImage = Boolean(message.imageUrl);
  const hasVideo = Boolean(message.videoUrl);
  const hasFile = Boolean(message.file?.url);

  useEffect(() => {
    if (!isLightboxOpen) return;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setIsLightboxOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isLightboxOpen]);

  return (
    <>
      <div
        className={`flex w-full gap-2 ${isOwnMessage ? "justify-end" : "justify-start"} ${
          isHighlighted ? "rounded-2xl ring-2 ring-accent/70 ring-offset-2 ring-offset-background" : ""
        }`}
      >
        {isGroup && !isOwnMessage ? (
          <div className="w-7 shrink-0 self-end">
            {showSenderHeader ? (
              <Avatar className="size-7">
                {message.senderAvatar ? (
                  <Avatar.Image alt={message.senderName} src={message.senderAvatar} />
                ) : null}
                <Avatar.Fallback className="text-[10px] font-medium">
                  {message.senderInitials}
                </Avatar.Fallback>
              </Avatar>
            ) : null}
          </div>
        ) : null}

        <div
          className={`max-w-[min(86%,28rem)] rounded-2xl px-3 py-2 text-[15px] leading-snug sm:max-w-[min(75%,28rem)] sm:px-3.5 ${
            isOwnMessage
              ? "rounded-br-md bg-accent text-accent-foreground"
              : "rounded-bl-md bg-surface"
          }`}
        >
          {showSenderHeader && !isOwnMessage ? (
            <p className="mb-1 text-[11px] font-semibold text-accent">{message.senderName}</p>
          ) : null}

          {hasImage ? (
            <button
              type="button"
              onClick={() => setIsLightboxOpen(true)}
              className="mb-1.5 block w-full cursor-zoom-in overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:rounded-xl"
              aria-label="View full image"
            >
              <img
                src={withTransform(message.imageUrl, IMAGE_TRANSFORM)}
                alt="Shared image"
                loading="lazy"
                className="h-auto max-h-48 w-full object-cover transition-transform duration-200 hover:scale-[1.01] sm:max-h-60"
              />
            </button>
          ) : null}

          {hasVideo ? <MessageVideo src={message.videoUrl} /> : null}
          {hasFile ? <FileAttachmentCard file={message.file} isOwnMessage={isOwnMessage} /> : null}

          {message.text ? (
            <p className="whitespace-pre-wrap wrap-break-word">{message.text}</p>
          ) : null}

          <div
            className={`mt-1 flex items-center gap-1 text-[11px] tabular-nums ${
              isOwnMessage ? "justify-end text-accent-foreground/75" : "text-muted"
            }`}
          >
            <span>{message.time}</span>
            {isOwnMessage ? <DeliveryReceipt message={message} isGroup={isGroup} /> : null}
          </div>
        </div>
      </div>

      {isLightboxOpen && hasImage ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
          onClick={() => setIsLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setIsLightboxOpen(false)}
            aria-label="Close image preview"
            className="absolute right-4 top-4 flex size-10 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <XIcon className="size-5" />
          </button>
          <img
            src={message.imageUrl}
            alt="Full size shared image"
            className="max-h-[90dvh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      ) : null}
    </>
  );
}
