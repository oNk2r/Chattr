export function formatMessageTime(date) {
  if (!date) return "";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getDateKey(date) {
  if (!date) return "";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";
  return `${parsed.getFullYear()}-${parsed.getMonth()}-${parsed.getDate()}`;
}

export function formatMessageDateLabel(date) {
  if (!date) return "";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";

  const now = new Date();
  const todayKey = getDateKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getDateKey(yesterday);
  const targetKey = getDateKey(parsed);

  if (targetKey === todayKey) return "Today";
  if (targetKey === yesterdayKey) return "Yesterday";

  const sameYear = parsed.getFullYear() === now.getFullYear();
  return parsed.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export function formatConversationTime(date) {
  if (!date) return "";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";

  const now = new Date();
  const todayKey = getDateKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const targetKey = getDateKey(parsed);

  if (targetKey === todayKey) {
    return formatMessageTime(parsed);
  }
  if (targetKey === getDateKey(yesterday)) {
    return "Yesterday";
  }

  return parsed.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

export function formatLastSeen(date) {
  if (!date) return "Offline";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "Offline";

  const diffMs = Date.now() - parsed.getTime();
  const diffMin = Math.floor(diffMs / 60000);

  if (diffMin < 1) return "Last seen just now";
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;

  const now = new Date();
  if (getDateKey(parsed) === getDateKey(now)) {
    return `Last seen today at ${formatMessageTime(parsed)}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (getDateKey(parsed) === getDateKey(yesterday)) {
    return `Last seen yesterday at ${formatMessageTime(parsed)}`;
  }

  return `Last seen ${parsed.toLocaleDateString([], { month: "short", day: "numeric" })}`;
}

export function formatFileSize(bytes = 0) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getSenderId(message) {
  if (!message?.senderId) return "";
  return String(message.senderId?._id || message.senderId);
}

export function getConversationDisplay(conversation, authUserId) {
  if (!conversation) {
    return { name: "", avatarUrl: "", isGroup: false, participants: [] };
  }

  const participants = conversation.participants || [];
  if (conversation.isGroup) {
    return {
      name: conversation.name || "Group Chat",
      avatarUrl: conversation.avatar || "",
      isGroup: true,
      participants,
      partner: null,
    };
  }

  const partner =
    participants.find((p) => String(p._id) !== String(authUserId)) || participants[0] || null;

  return {
    name: partner?.fullName || "Unknown User",
    avatarUrl: partner?.profilePic || "",
    isGroup: false,
    participants,
    partner,
  };
}

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25MB
const BLOCKED_EXTENSIONS = new Set([
  ".exe",
  ".bat",
  ".cmd",
  ".sh",
  ".msi",
  ".dll",
  ".vbs",
  ".scr",
  ".ps1",
  ".com",
  ".pif",
  ".jar",
]);

export function validateAttachmentFile(file) {
  if (!file) return { valid: false, error: "No file selected." };
  const dotIdx = file.name.lastIndexOf(".");
  const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : "";
  if (BLOCKED_EXTENSIONS.has(ext)) {
    return { valid: false, error: "Executable and script files are not allowed." };
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return { valid: false, error: "File is too large. Maximum size is 25MB." };
  }
  return { valid: true, error: null };
}
