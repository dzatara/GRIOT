import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import type { AttachPorts, ProcessedImage } from './attachPhoto';

/**
 * The native half of attaching a photo, kept to one file.
 *
 * Three jobs, each with a reason worth writing down:
 *
 * - **Re-encode, always.** The pipeline writes new pixels, so EXIF — including the coordinates of wherever the
 *   person was standing — is gone. The original is never copied through.
 * - **Two sizes.** A full image capped at 1600 px for looking at, and a 320 px thumbnail for the strip. A
 *   journal of fifty photos that each load at full size is a journal that scrolls badly by month three.
 * - **Copy into the sandbox.** The picker's URI is a cache path that the system may clear; the journal owns
 *   its files, or it will find holes in them later.
 */

const FULL_MAX_WIDTH = 1600;
const THUMB_WIDTH = 320;

async function reencode(uri: string, width: number | null): Promise<ProcessedImage & { file: File }> {
  const context = ImageManipulator.manipulate(uri);
  const resized = width ? context.resize({ width }) : context;
  const image = await resized.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82 });
  const file = new File(saved.uri);
  return { uri: saved.uri, width: saved.width, height: saved.height, bytes: file.size ?? 0, file };
}

/** Picks from the library or the camera and hands back processed pixels in the cache. */
export async function pickProcessedImage(source: 'library' | 'camera'): Promise<ProcessedImage | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return null;
    const shot = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, exif: false });
    const asset = shot.canceled ? null : shot.assets[0];
    if (!asset) return null;
    return reencode(asset.uri, FULL_MAX_WIDTH);
  }

  // No permission request for the library on purpose: the system picker is the grant, and asking first is the
  // pattern that made people distrust photo dialogs.
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, exif: false });
  const asset = picked.canceled ? null : picked.assets[0];
  if (!asset) return null;
  return reencode(asset.uri, FULL_MAX_WIDTH);
}

/** Copies the processed image and its thumbnail into the app's storage; returns paths relative to Documents. */
export async function storeProcessedImage(
  entryId: string,
  processed: ProcessedImage,
): Promise<{ relPath: string; thumbRelPath: string }> {
  const folder = new Directory(Paths.document, 'media', entryId);
  if (!folder.exists) folder.create({ intermediates: true, idempotent: true });

  const stamp = Date.now().toString(36);
  const fullTarget = new File(folder, `${stamp}.jpg`);
  const source = new File(processed.uri);
  if (fullTarget.exists) fullTarget.delete();
  source.copy(fullTarget);

  const thumb = await reencode(processed.uri, THUMB_WIDTH);
  const thumbTarget = new File(folder, `${stamp}-thumb.jpg`);
  if (thumbTarget.exists) thumbTarget.delete();
  thumb.file.copy(thumbTarget);

  return {
    relPath: `media/${entryId}/${stamp}.jpg`,
    thumbRelPath: `media/${entryId}/${stamp}-thumb.jpg`,
  };
}

/** Resolves a stored relative path to a URI the Image component can use. */
export function mediaUri(relPath: string): string {
  return new File(Paths.document, relPath).uri;
}

export function createExpoAttachPorts(ports: Omit<AttachPorts, 'pickImage' | 'storeImage'>): AttachPorts {
  return {
    pickImage: pickProcessedImage,
    storeImage: storeProcessedImage,
    ...ports,
  };
}
