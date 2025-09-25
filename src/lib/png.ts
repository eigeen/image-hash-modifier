// PNG 格式处理模块
// 提供 PNG 文件检测和数据块插入功能，用于在不影响图像显示的前提下修改文件哈希

import { crc32 } from './crc32'

// PNG 文件签名（固定的 8 字节文件头）
const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
// IEND 块类型标识（PNG 文件结束标记）
const IEND_BYTES = new Uint8Array([73, 69, 78, 68])

/**
 * 以大端序读取 32 位无符号整数
 * PNG 格式使用大端序存储所有多字节数值
 *
 * @param view - 字节数组
 * @param offset - 读取起始位置
 * @returns number - 读取的 32 位整数值
 */
function readUint32BE(view: Uint8Array, offset: number): number {
  const byte1 = view[offset]
  const byte2 = view[offset + 1]
  const byte3 = view[offset + 2]
  const byte4 = view[offset + 3]
  if (
    byte1 === undefined ||
    byte2 === undefined ||
    byte3 === undefined ||
    byte4 === undefined
  ) {
    throw new Error(
      `Invalid offset ${offset} for array of length ${view.length}`,
    )
  }
  return ((byte1 << 24) | (byte2 << 16) | (byte3 << 8) | byte4) >>> 0 // >>> 0 确保结果为无符号 32 位整数
}

/**
 * 以大端序写入 32 位无符号整数
 * 用于写入 PNG 数据块的长度和 CRC 校验值
 *
 * @param view - 目标字节数组
 * @param offset - 写入起始位置
 * @param value - 要写入的 32 位整数值
 */
function writeUint32BE(view: Uint8Array, offset: number, value: number) {
  view[offset] = (value >>> 24) & 0xff
  view[offset + 1] = (value >>> 16) & 0xff
  view[offset + 2] = (value >>> 8) & 0xff
  view[offset + 3] = value & 0xff
}

/**
 * 编码 PNG 数据块类型
 * PNG 数据块类型必须是 4 个 ASCII 字母字符（大写或小写）
 * 大小写有特殊含义：大写=关键块，小写=辅助块
 *
 * @param type - 数据块类型字符串（如 'iTXt', 'tEXt'）
 * @returns Uint8Array - 编码后的 4 字节块类型
 * @throws Error - 当类型格式不正确时抛出异常
 */
function encodeChunkType(type: string): Uint8Array {
  if (type.length !== 4) {
    throw new Error('PNG chunk type 必须为 4 个字符')
  }

  const bytes = new Uint8Array(4)
  for (let i = 0; i < 4; i++) {
    const code = type.charCodeAt(i)
    // 检查字符是否为 ASCII 字母（A-Z 或 a-z）
    if (code < 65 || code > 122 || (code > 90 && code < 97)) {
      throw new Error('PNG chunk type 仅允许字母字符')
    }
    bytes[i] = code
  }
  return bytes
}

/**
 * 比较数据块类型是否匹配
 * 用于在 PNG 文件中定位特定类型的数据块
 *
 * @param view - PNG 文件数据
 * @param offset - 块类型在文件中的偏移位置
 * @param target - 目标块类型的字节表示
 * @returns boolean - 是否匹配
 */
function chunkTypeEquals(
  view: Uint8Array,
  offset: number,
  target: Uint8Array,
): boolean {
  for (let i = 0; i < target.length; i++) {
    if (view[offset + i] !== target[i]) {
      return false
    }
  }
  return true
}

/**
 * 检测文件是否为有效的 PNG 格式
 * 通过验证文件头的 8 字节签名来判断
 *
 * @param buf - 文件的二进制数据
 * @returns boolean - 是否为 PNG 文件
 */
export function isPng(buf: ArrayBuffer): boolean {
  if (buf.byteLength < PNG_SIGNATURE.length) {
    return false
  }

  const bytes = new Uint8Array(buf, 0, PNG_SIGNATURE.length)
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) {
      return false
    }
  }
  return true
}

/**
 * 在 PNG 文件中插入新的数据块
 * 新块将插入在 IEND 块之前，确保文件格式的正确性
 *
 * PNG 数据块结构：
 * - 长度 (4 字节大端序)
 * - 类型 (4 字节 ASCII)
 * - 数据 (长度字节)
 * - CRC32 (4 字节大端序)
 *
 * @param buf - 原始 PNG 文件数据
 * @param type - 数据块类型（如 'iTXt', 'tEXt'）
 * @param data - 要插入的数据内容
 * @returns ArrayBuffer - 插入数据块后的新 PNG 文件
 * @throws Error - 当文件格式不正确时抛出异常
 */
export function insertChunk(
  buf: ArrayBuffer,
  type: string,
  data: Uint8Array,
): ArrayBuffer {
  if (!isPng(buf)) {
    throw new Error('文件不是合法 PNG')
  }

  const typeBytes = encodeChunkType(type)
  const source = new Uint8Array(buf)
  let offset = PNG_SIGNATURE.length
  let iendOffset = -1

  // 遍历所有数据块，查找 IEND 块的位置
  while (offset + 8 <= source.length) {
    const dataLength = readUint32BE(source, offset)
    const chunkStart = offset + 4

    // 验证数据块长度的合理性
    if (offset + 8 + dataLength + 4 > source.length) {
      throw new Error('PNG 数据块长度异常')
    }

    // 检查是否为 IEND 块
    if (chunkTypeEquals(source, chunkStart, IEND_BYTES)) {
      iendOffset = offset
      break
    }

    // 跳到下一个数据块：4字节长度 + 4字节类型 + 数据长度 + 4字节CRC
    offset += 12 + dataLength
  }

  if (iendOffset === -1) {
    throw new Error('PNG 缺少 IEND 块')
  }

  // 构建新的数据块
  const chunkLength = data.length
  const chunk = new Uint8Array(12 + chunkLength)

  // 写入数据长度
  writeUint32BE(chunk, 0, chunkLength)
  // 写入块类型
  chunk.set(typeBytes, 4)
  // 写入数据内容
  chunk.set(data, 8)

  // 计算并写入 CRC32 校验值（包含类型和数据）
  const crcInput = chunk.subarray(4, 8 + chunkLength)
  const crc = crc32(crcInput)
  writeUint32BE(chunk, 8 + chunkLength, crc)

  // 组装新的 PNG 文件：原始部分 + 新块 + IEND及后续部分
  const result = new Uint8Array(source.length + chunk.length)
  result.set(source.subarray(0, iendOffset), 0)
  result.set(chunk, iendOffset)
  result.set(source.subarray(iendOffset), iendOffset + chunk.length)

  return result.buffer
}
