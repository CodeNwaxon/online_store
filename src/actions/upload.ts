'use server';

import crypto from 'crypto';

export async function uploadImageToCloudinary(formData: FormData): Promise<any> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary environment variables (CLOUD_NAME, API_KEY, API_SECRET) are missing');
  }

  // Create signature
  const timestamp = Math.round(new Date().getTime() / 1000).toString();
  
  // For signed uploads without an upload_preset, we only need to hash timestamp + api_secret
  const signatureString = `timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(signatureString).digest('hex');

  // We can safely remove upload_preset if it exists on formData because it's unsigned by default.
  // Actually, Cloudinary signed uploads don't need upload_preset unless the preset has strict settings, 
  // but if we do use it, it must be included in the signature. To make it strictly secure and simple, 
  // we'll just omit the upload_preset and only use signed auth.
  formData.delete('upload_preset');
  
  formData.append('api_key', apiKey);
  formData.append('timestamp', timestamp);
  formData.append('signature', signature);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    {
      method: 'POST',
      body: formData,
    }
  );

  if (!res.ok) {
    const errorText = await res.text();
    console.error("Cloudinary upload failed:", errorText);
    throw new Error('Failed to upload image to Cloudinary');
  }

  const data = await res.json();
  return data;
}

export async function deleteImagesFromCloudinary(urls: string[]): Promise<void> {
  if (urls.length === 0) return;

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary environment variables are missing for image deletion.');
  }

  const deletionErrors: Error[] = [];
  for (const url of urls) {
    if (!url || typeof url !== 'string') continue;
    try {
      const parsedUrl = new URL(url);
      const pathParts = parsedUrl.pathname.split('/').filter(Boolean);
      if (parsedUrl.hostname !== 'res.cloudinary.com' || pathParts[0] !== cloudName || pathParts[1] !== 'image' || pathParts[2] !== 'upload') continue;

      const versionIndex = pathParts.findIndex((part, index) => index > 2 && /^v\d+$/.test(part));
      if (versionIndex < 0) continue;
      const publicIdParts = pathParts.slice(versionIndex + 1);
      const lastPart = publicIdParts[publicIdParts.length - 1];
      if (!lastPart) continue;
      publicIdParts[publicIdParts.length - 1] = lastPart.replace(/\.[^/.]+$/, '');
      const publicId = publicIdParts.join('/');
      if (!publicId) continue;

      const timestamp = Math.round(new Date().getTime() / 1000).toString();
      const signatureString = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
      const signature = crypto.createHash('sha1').update(signatureString).digest('hex');

      const formData = new FormData();
      formData.append('public_id', publicId);
      formData.append('api_key', apiKey);
      formData.append('timestamp', timestamp);
      formData.append('signature', signature);

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`,
        {
          method: 'POST',
          body: formData,
        }
      );
      
      const result = await res.json();
      if (!res.ok || (result.result !== 'ok' && result.result !== 'not found')) {
        throw new Error(`Cloudinary did not delete image ${publicId}: ${result.error?.message || result.result || res.statusText}`);
      }
    } catch (err) {
      console.error('Error during Cloudinary deletion:', err);
      deletionErrors.push(err instanceof Error ? err : new Error(String(err)));
    }
  }

  if (deletionErrors.length > 0) {
    throw new Error(`Failed to delete ${deletionErrors.length} image(s) from Cloudinary.`);
  }
}
