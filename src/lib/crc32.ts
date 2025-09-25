// CRC32 校验算法实现
// 用于 PNG 数据块的完整性校验，符合 PNG 规范要求

/**
 * CRC32 查找表
 * 预计算的查承表，使用标准的 CRC32 多项式 0xEDB88320
 * 这是 IEEE 802.3 标准中使用的多项式，也是 PNG 规范指定的算法
 */
const TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    // 对每个字节值进行 8 次位操作
    for (let k = 0; k < 8; k++) {
      if ((c & 1) === 1) {
        // 如果最低位为 1，则右移并与多项式进行异或
        c = 0xedb88320 ^ (c >>> 1)
      } else {
        // 否则直接右移
        c >>>= 1
      }
    }
    table[i] = c >>> 0 // 确保结果为无符号 32 位整数
  }
  return table
})()

/**
 * 计算数据的 CRC32 校验值
 * 使用标准的 CRC32 算法，兼容 PNG 规范要求
 *
 * CRC32 算法步骤：
 * 1. 初始化寄存器为 0xFFFFFFFF
 * 2. 对每个字节，使用查找表进行计算
 * 3. 最终结果与 0xFFFFFFFF 进行异或
 *
 * @param data - 要计算校验值的数据
 * @param seed - 初始种子值，默认为 0
 * @returns number - 32 位无符号整数的 CRC32 值
 */
export function crc32(data: Uint8Array, seed = 0): number {
  // 初始化 CRC 寄存器
  let crc = (seed ^ 0xffffffff) >>> 0

  // 遍历每个字节进行计算
  for (let i = 0; i < data.length; i++) {
    const byte = data[i]
    if (byte === undefined) continue
    const idx = (crc ^ byte) & 0xff
    const tableValue = TABLE[idx]
    if (tableValue === undefined) continue
    crc = (tableValue ^ (crc >>> 8)) >>> 0
  }

  // 最终异或操作得到结果
  return (crc ^ 0xffffffff) >>> 0
}
