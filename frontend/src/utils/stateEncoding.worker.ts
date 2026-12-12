import { encodeState } from './stateEncoding'

interface EncodeRequest {
  requestId: number
  serialized: string
}

self.onmessage = (event: MessageEvent<EncodeRequest>) => {
  const startedAt = performance.now()
  const encoded = encodeState(event.data.serialized)
  self.postMessage({
    requestId: event.data.requestId,
    ...encoded,
    encodingMs: Number((performance.now() - startedAt).toFixed(1))
  })
}
