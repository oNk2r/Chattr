import { useEffect, useMemo, useRef } from "react";
import { Button, TextArea } from "@heroui/react";
import {
  FileTextIcon,
  LoaderIcon,
  PaperclipIcon,
  SendHorizontalIcon,
  VideoIcon,
  XIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import useKeyboardSound from "../../hooks/useKeyboardSound";
import { formatFileSize, validateAttachmentFile } from "../../lib/utils";
import { useChatStore } from "../../store/useChatStore";
import { useSelectedConversation } from "../../hooks/useSelectedConversation";

export function ChatComposer({ pendingFile, onChangePendingFile }) {
  const composerText = useChatStore((state) => state.composerText);
  const isSoundEnabled = useChatStore((state) => state.isSoundEnabled);
  const sendMediaMessage = useChatStore((state) => state.sendMediaMessage);
  const isSendingMedia = useChatStore((state) => state.isSendingMedia);
  const isSendingMessage = useChatStore((state) => state.isSendingMessage);
  const sendTextMessage = useChatStore((state) => state.sendTextMessage);
  const setComposerText = useChatStore((state) => state.setComposerText);
  const emitTypingStart = useChatStore((state) => state.emitTypingStart);
  const emitTypingStop = useChatStore((state) => state.emitTypingStop);

  const { activeConversationId } = useSelectedConversation();
  const { playRandomKeyStrokeSound } = useKeyboardSound();
  const fileInputRef = useRef(null);
  const textAreaRef = useRef(null);
  const lastTypingEmitRef = useRef(0);
  const stopTypingTimeoutRef = useRef(null);

  const imagePreviewUrl = useMemo(() => {
    if (!pendingFile || !pendingFile.type?.startsWith("image/")) return null;
    return URL.createObjectURL(pendingFile);
  }, [pendingFile]);

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    };
  }, [imagePreviewUrl]);

  useEffect(() => {
    const node = textAreaRef.current;
    const el = node?.tagName === "TEXTAREA" ? node : node?.querySelector?.("textarea");
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [composerText]);

  useEffect(() => {
    return () => {
      if (stopTypingTimeoutRef.current) clearTimeout(stopTypingTimeoutRef.current);
      if (activeConversationId) emitTypingStop(activeConversationId);
    };
  }, [activeConversationId, emitTypingStop]);

  const playSoundIfEnabled = () => {
    if (isSoundEnabled) playRandomKeyStrokeSound();
  };

  const handleTypingActivity = (nextValue) => {
    if (!activeConversationId) return;
    if (!nextValue.trim()) {
      emitTypingStop(activeConversationId);
      if (stopTypingTimeoutRef.current) clearTimeout(stopTypingTimeoutRef.current);
      return;
    }

    const now = Date.now();
    if (now - lastTypingEmitRef.current > 1800) {
      emitTypingStart(activeConversationId);
      lastTypingEmitRef.current = now;
    }

    if (stopTypingTimeoutRef.current) clearTimeout(stopTypingTimeoutRef.current);
    stopTypingTimeoutRef.current = setTimeout(() => {
      emitTypingStop(activeConversationId);
    }, 2200);
  };

  const handleSend = async () => {
    if (isSendingMessage || isSendingMedia) return;
    if (!composerText.trim() && !pendingFile) return;

    if (stopTypingTimeoutRef.current) clearTimeout(stopTypingTimeoutRef.current);

    if (pendingFile) {
      const fileToSend = pendingFile;
      onChangePendingFile(null);
      const didSend = await sendMediaMessage({
        conversationId: activeConversationId,
        file: fileToSend,
        text: composerText,
      });
      if (didSend) playSoundIfEnabled();
      return;
    }

    const didSendMessage = await sendTextMessage(activeConversationId);
    if (didSendMessage) playSoundIfEnabled();
  };

  const handleComposerTextChange = (event) => {
    const val = event.target.value;
    setComposerText(val);
    handleTypingActivity(val);
    playSoundIfEnabled();
  };

  const handleFilePick = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const { valid, error } = validateAttachmentFile(file);
    if (!valid) {
      toast.error(error);
      return;
    }
    onChangePendingFile(file);
  };

  const isSendDisabled =
    (!composerText.trim() && !pendingFile) || isSendingMessage || isSendingMedia;

  return (
    <footer className="shrink-0 border-t border-border bg-background/95 px-2 pb-2.5 pt-2 backdrop-blur-md sm:px-3">
      {isSendingMedia ? (
        <div className="mx-auto mb-2 flex max-w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-muted">
          <LoaderIcon
            className="size-4 shrink-0 animate-spin text-accent"
            strokeWidth={2}
            aria-hidden
          />
          <span className="truncate">Uploading attachment...</span>
        </div>
      ) : null}

      {pendingFile && !isSendingMedia ? (
        <div className="mx-auto mb-2 flex items-center gap-2.5 rounded-xl border border-border bg-surface px-3 py-2">
          {imagePreviewUrl ? (
            <img
              src={imagePreviewUrl}
              alt="Selected attachment preview"
              className="size-11 shrink-0 rounded-lg object-cover"
            />
          ) : (
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
              {pendingFile.type?.startsWith("video/") ? (
                <VideoIcon className="size-5" aria-hidden />
              ) : (
                <FileTextIcon className="size-5" aria-hidden />
              )}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold">{pendingFile.name}</p>
            <p className="text-[11px] text-muted">{formatFileSize(pendingFile.size)}</p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            isIconOnly
            aria-label="Remove attachment"
            onPress={() => onChangePendingFile(null)}
          >
            <XIcon className="size-4" aria-hidden />
          </Button>
        </div>
      ) : null}

      <div className="mx-auto flex w-full max-w-full items-end gap-1.5 sm:gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.json,.zip"
          className="sr-only"
          disabled={isSendingMedia}
          tabIndex={-1}
          aria-hidden
          onChange={handleFilePick}
        />
        <Button
          variant="ghost"
          isIconOnly
          isDisabled={isSendingMedia}
          aria-label="Attach file or media"
          title="Attach file or media"
          className="size-9 shrink-0 touch-manipulation self-end text-accent"
          onPress={() => fileInputRef.current?.click()}
        >
          <PaperclipIcon className="size-5" strokeWidth={2} />
        </Button>
        <TextArea
          ref={textAreaRef}
          fullWidth
          variant="secondary"
          placeholder={pendingFile ? "Add a caption..." : "Message..."}
          aria-label="Message"
          rows={1}
          value={composerText}
          onChange={handleComposerTextChange}
          onBlur={() => {
            if (activeConversationId) emitTypingStop(activeConversationId);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              handleSend();
            }
          }}
          className="flex-1 rounded-2xl"
          classNames={{ input: "max-h-[120px] resize-none overflow-y-auto py-2" }}
        />

        <Button
          variant="primary"
          isIconOnly
          isDisabled={isSendDisabled}
          aria-label="Send message"
          title="Send message"
          className="size-9 shrink-0 self-end"
          onPress={handleSend}
        >
          {isSendingMessage || isSendingMedia ? (
            <LoaderIcon className="size-4 animate-spin" aria-hidden />
          ) : (
            <SendHorizontalIcon className="size-5" aria-hidden />
          )}
        </Button>
      </div>
    </footer>
  );
}
