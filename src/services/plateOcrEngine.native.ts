import TextRecognition from '@react-native-ml-kit/text-recognition';
import { NativeModules } from 'react-native';

import { registerTextRecognizer } from '@/services/plateRecognition';

/**
 * Plugs Google ML Kit's on-device text recognition into the plate reader.
 * Runs offline and costs nothing per scan.
 *
 * The native module only exists in builds made after it was added. An older
 * build receiving a JS-only update would crash on first use, so register only
 * when it is really there; otherwise the rider types the number as before.
 */
export function registerPlateOcr(): void {
  if (!NativeModules.TextRecognition) return;

  registerTextRecognizer(async (uri) => {
    const result = await TextRecognition.recognize(uri);
    // Lines, not blocks: a plate's number and its state name often land in
    // one block, and the picker already joins neighbouring lines itself.
    return result.blocks.flatMap((block) => block.lines.map((line) => line.text));
  });
}
