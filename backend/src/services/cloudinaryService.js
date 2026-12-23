import { env } from "../config/env.js";
import { publicIdFromUrl } from "../utils/cloudinaryUrl.js";

export async function deleteImageByUrl(url) {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  if (!url || !cloudName || !apiKey || !apiSecret) return false;

  const publicId = publicIdFromUrl(url, cloudName);
  if (!publicId) return false;

  const credentials = Buffer.from(`${apiKey}:${apiSecret}`).toString("base64");
  const body = new URLSearchParams();
  body.append("public_ids[]", publicId);
  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/resources/image/upload`,
    {
      method: "DELETE",
      headers: { Authorization: `Basic ${credentials}` },
      body,
    }
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Cloudinary delete failed (${response.status}): ${text}`);
  }

  const result = await response.json();
  return result.deleted?.[publicId] === "deleted";
}
