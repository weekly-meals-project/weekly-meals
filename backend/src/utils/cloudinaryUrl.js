// Pure helper (no dependencies): extracts the Cloudinary public_id from a delivery URL such as
// https://res.cloudinary.com/<cloud>/image/upload/v1700000000/folder/name.jpg  ->  folder/name
export function publicIdFromUrl(url, cloudName) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:" || u.hostname !== "res.cloudinary.com") return null;
  const parts = u.pathname.split("/").filter(Boolean); // [cloud, "image", "upload", ...]
  if (parts[0] !== cloudName || parts[1] !== "image" || parts[2] !== "upload") return null;
  const rest = parts.slice(3);
  if (rest.length && /^v\d+$/.test(rest[0])) rest.shift(); // version segment
  if (!rest.length) return null;
  const decoded = decodeURIComponent(rest.join("/"));
  return decoded.replace(/\.[A-Za-z0-9]+$/, ""); // drop the file extension
}
