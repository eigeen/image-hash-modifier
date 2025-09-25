// 安全随机数生成模块
// 提供密码学安全的随机字节生成功能，用于创建不可预测的哈希扰动数据

/**
 * 生成安全的随机字节数组
 * 优先使用 Web Crypto API，如果不可用则退回到 Math.random()
 * 注意：Math.random() 不具有密码学安全性，仅作为后备方案
 *
 * @param length - 需要生成的字节数量
 * @returns Uint8Array - 随机字节数组
 * @throws Error - 当长度为负数时抛出异常
 */
export function randomBytes(length: number): Uint8Array {
  if (length < 0) {
    throw new Error('length 不能为负数')
  }

  const out = new Uint8Array(length)
  if (length === 0) {
    return out
  }

  // 优先尝试使用安全的 Web Crypto API
  const cryptoImpl: Crypto | undefined = globalThis.crypto
  if (cryptoImpl?.getRandomValues) {
    cryptoImpl.getRandomValues(out)
    return out
  }

  // 后备方案：使用 Math.random()（非密码学安全）
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.floor(Math.random() * 256)
  }
  return out
}
