function toMillis(value: unknown): number {
  if (!value) return Number.NaN;
  if (typeof value === 'object' && value !== null) {
    const timestamp = value as { toMillis?: () => number; toDate?: () => Date; seconds?: number };
    if (typeof timestamp.toMillis === 'function') return timestamp.toMillis();
    if (typeof timestamp.toDate === 'function') return timestamp.toDate().getTime();
    if (typeof timestamp.seconds === 'number') return timestamp.seconds * 1000;
  }
  return new Date(value as string | number).getTime();
}

export function isBlogPostExpired(post: Record<string, unknown>, now = Date.now()): boolean {
  if (post.expiryDateSetByAdmin !== true) return false;

  const storedExpiry = toMillis(post.expiresAt);
  return Number.isFinite(storedExpiry) && storedExpiry <= now;
}

function isCloudinaryImageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.hostname === 'res.cloudinary.com' && url.pathname.includes('/image/upload/');
  } catch {
    return false;
  }
}

export function getUploadedBlogImageUrls(post: Record<string, unknown>): string[] {
  const images = Array.isArray(post.images) ? post.images : [];
  const candidates: { url: string; source?: unknown }[] = images
    .filter((image): image is Record<string, unknown> => typeof image === 'object' && image !== null)
    .filter(image => typeof image.url === 'string')
    .map(image => ({ url: image.url as string, source: image.source }));

  if (typeof post.imageUrl === 'string' && !candidates.some(image => image.url === post.imageUrl)) {
    candidates.push({ url: post.imageUrl });
  }

  const uploadedUrls = new Set<string>();
  for (const image of candidates) {
    const isLegacyCloudinaryUpload = image.source === undefined && isCloudinaryImageUrl(image.url);
    if ((image.source === 'upload' || isLegacyCloudinaryUpload) && isCloudinaryImageUrl(image.url)) {
      uploadedUrls.add(image.url);
    }
  }

  return [...uploadedUrls];
}