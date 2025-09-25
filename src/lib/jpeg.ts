// JPEG 格式处理模块
// 提供 JPEG 文件检测和段插入功能，用于在不影响图像显示的前提下修改文件哈希

// JPEG 段标记常量
const SOI = 0xffd8 // Start Of Image - 图像开始标记
const SOS = 0xffda // Start Of Scan - 扫描数据开始标记
const EOI = 0xffd9 // End Of Image - 图像结束标记

/**
 * 以大端序读取 16 位无符号整数
 * JPEG 格式使用大端序存储段长度
 *
 * @param view - 字节数组
 * @param offset - 读取起始位置
 * @returns number - 读取的 16 位整数值
 */
function readUint16BE(view: Uint8Array, offset: number): number {
  const byte1 = view[offset]
  const byte2 = view[offset + 1]
  if (byte1 === undefined || byte2 === undefined) {
    throw new Error(
      `Invalid offset ${offset} for array of length ${view.length}`,
    )
  }
  return ((byte1 << 8) | byte2) >>> 0
}

/**
 * 以大端序写入 16 位无符号整数
 * 用于写入 JPEG 段的标记和长度
 *
 * @param view - 目标字节数组
 * @param offset - 写入起始位置
 * @param value - 要写入的 16 位整数值
 */
function writeUint16BE(view: Uint8Array, offset: number, value: number) {
  view[offset] = (value >>> 8) & 0xff
  view[offset + 1] = value & 0xff
}

/**
 * 读取 JPEG 段标记
 * JPEG 段标记是 16 位值，通常以 0xFF 开头
 *
 * @param view - 字节数组
 * @param offset - 读取起始位置
 * @returns number - 段标记值
 */
function readMarker(view: Uint8Array, offset: number): number {
  const byte1 = view[offset]
  const byte2 = view[offset + 1]
  if (byte1 === undefined || byte2 === undefined) {
    throw new Error(
      `Invalid offset ${offset} for array of length ${view.length}`,
    )
  }
  return ((byte1 << 8) | byte2) >>> 0
}

/**
 * 检测文件是否为有效的 JPEG 格式
 * 通过验证文件开头的 SOI 标记（0xFFD8）来判断
 *
 * @param buf - 文件的二进制数据
 * @returns boolean - 是否为 JPEG 文件
 */
export function isJpeg(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 4) {
    return false
  }
  const bytes = new Uint8Array(buf)
  const start = readMarker(bytes, 0)
  return start === SOI
}

/**
 * 在 JPEG 文件中插入新的数据段
 * 新段将插入在扫描数据开始之前，确保不影响图像解码
 *
 * JPEG 段结构：
 * - 标记 (2 字节大端序, 如 0xFFFE, 0xFFE1)
 * - 长度 (2 字节大端序, 包括长度字段本身)
 * - 数据 (长度-2 字节)
 *
 * @param buf - 原始 JPEG 文件数据
 * @param marker - 段标记（0xFFFE=COM, 0xFFE1=APP1）
 * @param payload - 要插入的数据内容
 * @returns ArrayBuffer - 插入数据段后的新 JPEG 文件
 * @throws Error - 当文件格式不正确或数据过大时抛出异常
 */
export function insertSegment(
  buf: ArrayBuffer,
  marker: 0xfffe | 0xffe1,
  payload: Uint8Array,
): ArrayBuffer {
  if (!isJpeg(buf)) {
    throw new Error('文件不是合法 JPEG')
  }

  // JPEG 段长度不能超过 65535 字节（包含 2 字节长度字段）
  if (payload.length + 2 > 0xffff) {
    throw new Error('payload 过大，无法写入 JPEG 段')
  }

  const source = new Uint8Array(buf)
  let offset = 2 // 跳过 SOI 标记
  let insertOffset = -1

  // 遍历 JPEG 段，查找合适的插入位置
  while (offset + 1 < source.length) {
    if (source[offset] !== 0xff) {
      // 遇到非 0xFF 字节，说明进入了扫描数据区域
      insertOffset = offset
      break
    }

    const currentMarker = readMarker(source, offset)
    offset += 2

    // SOS 标记后是扫描数据，必须在此之前插入
    if (currentMarker === SOS) {
      insertOffset = offset - 2
      break
    }

    // EOI 是文件结束，在此之前插入
    if (currentMarker === EOI) {
      insertOffset = offset - 2
      break
    }

    // 不携带长度字段的特殊段（RSTn 重启段和 TEM 临时段）
    if (
      (currentMarker >= 0xffd0 && currentMarker <= 0xffd7) ||
      currentMarker === 0xff01
    ) {
      continue
    }

    // 读取段长度
    if (offset + 1 >= source.length) {
      throw new Error('JPEG 段长度字段缺失')
    }

    const segLength = readUint16BE(source, offset)
    if (segLength < 2) {
      throw new Error('JPEG 段长度非法')
    }

    const nextOffset = offset + segLength
    if (nextOffset > source.length) {
      throw new Error('JPEG 段超出文件范围')
    }

    offset = nextOffset
  }

  // 如果没找到合适位置，则在文件末尾插入（EOI 之前）
  if (insertOffset === -1) {
    insertOffset = source.length - 2
  }

  // 构建新的 JPEG 段
  const payloadLength = payload.length + 2
  const segment = new Uint8Array(2 + 2 + payload.length)

  // 写入段标记
  writeUint16BE(segment, 0, marker)
  // 写入段长度（包括长度字段本身）
  writeUint16BE(segment, 2, payloadLength)
  // 写入数据内容
  segment.set(payload, 4)

  // 组装新的 JPEG 文件：原始部分 + 新段 + 后续部分
  const result = new Uint8Array(source.length + segment.length)
  result.set(source.subarray(0, insertOffset), 0)
  result.set(segment, insertOffset)
  result.set(source.subarray(insertOffset), insertOffset + segment.length)

  return result.buffer
}
