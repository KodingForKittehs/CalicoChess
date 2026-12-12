import { compressToBase64 } from 'lz-string'

export const COMPRESSED_STATE_PREFIX = 'lz:'
const COMPRESSION_THRESHOLD = 1024 * 1024

export function encodeState(serialized: string): { stored: string; compressed: boolean } {
  const compressed = serialized.length > COMPRESSION_THRESHOLD
  return {
    stored: compressed
      ? `${COMPRESSED_STATE_PREFIX}${compressToBase64(serialized)}`
      : JSON.stringify(JSON.parse(serialized), null, 2),
    compressed
  }
}
