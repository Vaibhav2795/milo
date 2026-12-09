/**
 * Gets a photo ready to send: shrunk to at most 1600px on its long side as a
 * JPEG (a 4 MB phone photo becomes ~300 KB, plenty to read a receipt), plus a
 * small thumbnail the chat keeps to show what was sent.
 */

export type PreparedPhoto = {
  /** Base64 JPEG, no data: prefix. */
  image: string
  mimeType: "image/jpeg"
  /** A ~320px data: URL, shown in the chat. */
  thumb: string
}

export class PhotoError extends Error {}

const MAX_SIDE = 1600
const THUMB_SIDE = 320
const MAX_INPUT_BYTES = 25 * 1024 * 1024

export function isImageFile(file: File): boolean {
  return file.type.startsWith("image/") || /\.(?:jpe?g|png|webp|heic|heif)$/i.test(file.name)
}

export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (!isImageFile(file)) throw new PhotoError("That isn't a photo. Try a receipt or a payment screenshot.")
  if (file.size > MAX_INPUT_BYTES) throw new PhotoError("That photo is too large.")

  const source = await decode(file)
  try {
    const full = draw(source, MAX_SIDE).toDataURL("image/jpeg", 0.85)
    const thumb = draw(source, THUMB_SIDE).toDataURL("image/jpeg", 0.7)
    return { image: full.slice(full.indexOf(",") + 1), mimeType: "image/jpeg", thumb }
  } finally {
    if ("close" in source) source.close()
  }
}

async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" })
  } catch {
    // Older Safari: fall back to an <img>. HEIC opens on Apple devices only.
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } catch {
      throw new PhotoError("This photo couldn't be opened here. Try a screenshot or a JPEG.")
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

function draw(source: ImageBitmap | HTMLImageElement, maxSide: number): HTMLCanvasElement {
  const width = "naturalWidth" in source ? source.naturalWidth : source.width
  const height = "naturalHeight" in source ? source.naturalHeight : source.height
  const scale = Math.min(1, maxSide / Math.max(width, height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext("2d")
  if (!context) throw new PhotoError("This photo couldn't be opened here.")
  // Screenshots with transparency would turn black as JPEG: paint white first.
  context.fillStyle = "#fff"
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}
