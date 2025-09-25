export type Strategy =
  | { kind: 'png-metadata'; type?: 'iTXt' | 'tEXt'; size?: number }
  | { kind: 'jpeg-metadata'; marker?: 'COM' | 'APP1'; size?: number }
  | { kind: 'fallback-pixel'; enabled: boolean }

export interface ProcessRequest {
  file: ArrayBuffer
  filename: string
  strategy: Strategy
}

export type ProcessResult =
  | {
      ok: true
      file: ArrayBuffer
      strategyUsed: string
      elapsedMs: number
      originalHash: string
      modifiedHash: string
      metadata: Record<string, unknown>
    }
  | {
      ok: false
      error: string
      originalHash?: string
    }

export interface WorkerRequestMessage {
  id: string
  request: ProcessRequest
}

export interface WorkerResponseMessage {
  id: string
  result: ProcessResult
}
