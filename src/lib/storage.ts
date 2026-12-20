import { promises as fs } from "fs";
import path from "path";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";

/**
 * Хранилище файлов. STORAGE_DRIVER=local — папка STORAGE_DIR (свой сервер, Docker).
 * STORAGE_DRIVER=s3 — любое S3-совместимое хранилище: MinIO, Supabase Storage, Cloudflare R2.
 */
const driver = () => (process.env.STORAGE_DRIVER || "local").toLowerCase();

/**
 * Сколько мегабайт можно загрузить одним файлом. 0 — загрузка недоступна.
 * На Vercel диск только для чтения, поэтому без S3 файлы хранить негде,
 * а тело запроса ограничено 4,5 МБ.
 */
export function maxFileMb() {
  if (!process.env.VERCEL) return 20;
  return driver() === "s3" ? 4 : 0;
}

let s3: S3Client | null = null;
function s3c() {
  if (!s3)
    s3 = new S3Client({
      region: process.env.S3_REGION || "us-east-1",
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: true,
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY || "", secretAccessKey: process.env.S3_SECRET_KEY || "" },
    });
  return s3;
}
const bucket = () => process.env.S3_BUCKET || "lyceum-files";
const localPath = (key: string) => path.join(/*turbopackIgnore: true*/ process.env.STORAGE_DIR || "./storage", key.replace(/\.\./g, ""));

export async function putStored(key: string, body: Buffer, mime: string) {
  if (driver() === "s3") {
    await s3c().send(new PutObjectCommand({ Bucket: bucket(), Key: key, Body: body, ContentType: mime }));
    return;
  }
  const p = localPath(key);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, body);
}

export async function getStored(key: string): Promise<Buffer> {
  if (driver() === "s3") {
    const r = await s3c().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
    return Buffer.from(await r.Body!.transformToByteArray());
  }
  return fs.readFile(localPath(key));
}

export async function deleteStored(key: string) {
  if (driver() === "s3") {
    await s3c().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
    return;
  }
  await fs.unlink(localPath(key));
}

/** Имена файлов в «папке» хранилища, например backups/. */
export async function listStored(prefix: string): Promise<string[]> {
  if (driver() === "s3") {
    const keys: string[] = [];
    let token: string | undefined;
    do {
      const r = await s3c().send(new ListObjectsV2Command({ Bucket: bucket(), Prefix: prefix, ContinuationToken: token }));
      for (const o of r.Contents ?? []) if (o.Key) keys.push(o.Key);
      token = r.IsTruncated ? r.NextContinuationToken : undefined;
    } while (token);
    return keys;
  }
  const dir = localPath(prefix);
  try {
    return (await fs.readdir(dir)).map((f) => path.posix.join(prefix, f));
  } catch {
    return [];
  }
}
