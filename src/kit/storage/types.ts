export type Visibility = "public" | "private";

export type PutOptions = { contentType?: string; visibility?: Visibility };

export type Body = Buffer | Uint8Array | string | Blob;

export interface StorageDriver {
  put(key: string, body: Buffer, options: { contentType?: string }): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  exists(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
  /** Public URL for objects under the public/ prefix. */
  publicUrl(key: string): string;
  /** Time-limited URL for private objects. */
  signedUrl(key: string, expiresInSeconds: number): Promise<string>;
}
