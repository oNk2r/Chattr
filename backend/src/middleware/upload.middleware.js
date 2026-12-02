import multer from "multer";
import path from "path";

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB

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

const ALLOWED_MIME_PREFIXES = ["image/", "video/", "audio/", "text/"];
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/zip",
  "application/x-zip-compressed",
  "application/json",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/rtf",
  "application/octet-stream",
]);

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (BLOCKED_EXTENSIONS.has(ext)) {
      cb(new Error("Executable and script files are not allowed"));
      return;
    }

    const mime = (file.mimetype || "").toLowerCase();
    const isAllowedPrefix = ALLOWED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix));
    const isAllowedMime = ALLOWED_MIME_TYPES.has(mime);

    if (!isAllowedPrefix && !isAllowedMime) {
      cb(new Error("Unsupported file type"));
      return;
    }

    cb(null, true);
  },
});
