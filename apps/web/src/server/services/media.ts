import sharp from "sharp";
import { AwsClient } from "aws4fetch";
import { createHmac } from "node:crypto";
import { Denied } from "./auth";
function storage(id: string) {
  const {
    S3_BUCKET_URL: base,
    S3_ACCESS_KEY_ID: accessKeyId,
    S3_SECRET_ACCESS_KEY: secretAccessKey,
    S3_REGION: region,
  } = process.env;
  if (
    !base ||
    !accessKeyId ||
    !secretAccessKey ||
    !region ||
    !base.startsWith("https://")
  )
    throw Error("Storage unavailable");
  return {
    client: new AwsClient({
      service: "s3",
      accessKeyId,
      secretAccessKey,
      region,
    }),
    url: base.replace(/\/$/, "") + "/feed/" + id + ".webp",
  };
}
export async function prepare(id: string, image: string) {
  const [meta, data] = image.split(",");
  const input = Buffer.from(data, "base64");
  const invalid = new Denied("VALIDATION", 400);
  if (input.length > 5 * 1024 * 1024) throw invalid;
  const codec = sharp(input, { limitInputPixels: 20000000 });
  const info = await codec.metadata().catch(() => null);
  if (
    !info ||
    !["jpeg", "png", "webp"].includes(info.format) ||
    meta !== "data:image/" + info.format + ";base64"
  )
    throw invalid;
  const out = await codec
    .rotate()
    .resize({
      width: 1800,
      height: 1800,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp()
    .toBuffer()
    .catch(() => null);
  if (!out || out.length > 5 * 1024 * 1024) throw invalid;
  if (process.env.NODE_ENV !== "production" && !process.env.S3_BUCKET_URL)
    return new Uint8Array(out);
  const { client, url } = storage(id);
  const res = await client.fetch(url, {
    method: "PUT",
    headers: { "content-type": "image/webp" },
    body: new Uint8Array(out),
  });
  if (!res.ok) throw Error("Storage unavailable");
}
function signature(id: string, userId: string, expires: number) {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) throw Error("Missing key");
  return createHmac("sha256", secret)
    .update(JSON.stringify(["feed", id, userId, expires]))
    .digest("base64url");
}
export function imageUrl(id: string, userId: string) {
  const expires = Date.now() + 900000;
  return (
    "/api/posts/" +
    id +
    "/image?expires=" +
    expires +
    "&sig=" +
    signature(id, userId, expires)
  );
}
export function verifyImage(
  id: string,
  userId: string,
  expires: number,
  sig: string,
) {
  if (expires <= Date.now() || signature(id, userId, expires) !== sig)
    throw new Denied("FORBIDDEN", 403);
}
export async function download(id: string) {
  const { client, url } = storage(id);
  return (
    await client.sign(url + "?X-Amz-Expires=60", { aws: { signQuery: true } })
  ).url;
}
