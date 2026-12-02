import ImageKit, { toFile } from "@imagekit/nodejs";

const imagekit = new ImageKit({ privateKey: process.env.IMAGEKIT_PRIVATE_KEY });

function hasImageKitConfig() {
  return Boolean(process.env.IMAGEKIT_PRIVATE_KEY);
}

function createFileName(originalName = "upload") {
  const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, "_");
  return `chat-${Date.now()}-${safeName}`;
}

async function uploadChatMedia(file) {
  const fileName = createFileName(file.originalname);
  const isVisualMedia =
    file.mimetype?.startsWith("image/") || file.mimetype?.startsWith("video/");

  const result = await imagekit.files.upload({
    file: await toFile(file.buffer, fileName, { type: file.mimetype }),
    fileName,
    folder: isVisualMedia ? "/chat" : "/chat/files",
  });

  return {
    url: result.url,
    name: file.originalname || fileName,
    size: file.size || 0,
    mimeType: file.mimetype || "application/octet-stream",
  };
}

export { uploadChatMedia, hasImageKitConfig };
