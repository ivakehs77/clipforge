// Which files we accept as videos. The same list the backend allows.
export const VIDEO_EXTENSIONS = ['.mp4', '.mov', '.mkv', '.webm']

export function isVideoFile(file: File): boolean {
  const dot = file.name.lastIndexOf('.')
  return dot !== -1 && VIDEO_EXTENSIONS.includes(file.name.slice(dot).toLowerCase())
}
