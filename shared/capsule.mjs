// 前后端按同一套字符计数，歌曲名、分隔符和演唱者合并为一项。
export const capsuleTextLimit = 10000

export function isCapsulePhoto(value) {
  return typeof value === 'string' &&
    /^data:image\/(?:png|jpeg|gif|webp|avif|bmp);base64,[a-z0-9+/]+={0,2}$/i.test(value)
}
