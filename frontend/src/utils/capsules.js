export function capsuleDate(value) {
  if (!value) return null
  // YYYY-MM-DD 表示本地日历日，避免被 JavaScript 当作 UTC 午夜。
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T00:00:00' : value)
}

export function capsuleImage(item) {
  const image = item?.image
  return item?.type === 'photo' && typeof image === 'string' &&
    /^data:image\/(?:png|jpeg|gif|webp|avif|bmp);base64,[a-z0-9+/=]+$/i.test(image) ? image : ''
}
