// Optional dependency: if `@bam.tech/react-native-image-resizer` is not installed,
// the original photo is returned without compression.
let ImageResizer: any = null;
try {
  const mod = require('@bam.tech/react-native-image-resizer');
  ImageResizer = mod?.default ?? mod;
} catch {
  ImageResizer = null;
}

export const toFileUri = (path: string): string =>
  path.startsWith('file://') ||
  path.startsWith('content://') ||
  path.startsWith('http')
    ? path
    : `file://${path}`;

/**
 * Resize/compress a captured photo.
 * Returns the uri of the compressed image, or the original uri on failure.
 */
const compressImage = async (
  path: string,
  maxSize = 800,
  quality = 90
): Promise<string> => {
  const uri = toFileUri(path);

  if (!ImageResizer?.createResizedImage) {
    return uri;
  }

  try {
    const resized = await ImageResizer.createResizedImage(
      uri,
      maxSize,
      maxSize,
      'JPEG',
      quality,
      0
    );
    return resized?.uri ?? uri;
  } catch (error) {
    console.warn('[FaceDetection] Error compressing image:', error);
    return uri;
  }
};

export default compressImage;
