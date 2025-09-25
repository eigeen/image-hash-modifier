// SHA-256 哈希计算模块
// 提供基于 Web Crypto API 的安全哈希计算功能

// 预生成的十六进制转换表，优化性能
const HEX_TABLE = Array.from({ length: 256 }, (_, i) =>
  i.toString(16).padStart(2, '0'),
)

/**
 * 计算数据的 SHA-256 哈希值
 * 使用浏览器原生的 Web Crypto API，确保安全性和性能
 *
 * @param buf - 要计算哈希的二进制数据
 * @returns Promise<string> - 十六进制格式的 SHA-256 哈希值
 * @throws Error - 当当前环境不支持 SubtleCrypto 时抛出异常
 */
export async function sha256(buf: ArrayBuffer): Promise<string> {
  const cryptoImpl = globalThis.crypto
  if (!cryptoImpl?.subtle) {
    throw new Error('当前环境不支持 SubtleCrypto')
  }

  // 使用 SubtleCrypto API 计算 SHA-256 摘要
  const digest = await cryptoImpl.subtle.digest('SHA-256', buf)
  const bytes = new Uint8Array(digest)

  // 将字节数组转换为十六进制字符串
  let hex = ''
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i]
    if (byte !== undefined) {
      hex += HEX_TABLE[byte]
    }
  }
  return hex
}
