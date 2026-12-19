export const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

export const getMimeType = (ext) => {
  const types = {
    mp4: 'video/mp4', webm: 'video/webm', avi: 'video/x-msvideo',
    mov: 'video/quicktime', mkv: 'video/x-matroska', gif: 'image/gif',
    mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg',
    m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac',
    jpg: 'image/jpeg', png: 'image/png',
  };
  return types[ext] || 'application/octet-stream';
};

export const getFileExt = (name) => name.match(/\.[a-z0-9]+$/i)?.[0] || '';
export const describeError = (error) => error?.message || String(error);

const waitForVideo = (video, event, signal) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => finish(new Error('视频预览读取超时。')), 8_000);
  const ready = () => finish();
  const failed = () => finish(new Error('浏览器无法读取此视频。'));
  const aborted = () => finish(signal.reason);
  function finish(error) {
    clearTimeout(timer);
    video.removeEventListener(event, ready);
    video.removeEventListener('error', failed);
    signal.removeEventListener('abort', aborted);
    if (error) reject(error);
    else resolve();
  }
  video.addEventListener(event, ready);
  video.addEventListener('error', failed);
  signal.addEventListener('abort', aborted);
});

export const generateThumbnails = async (file, signal, onMetadata = () => {}) => {
  const video = document.createElement('video');
  const canvas = document.createElement('canvas');
  canvas.width = 200;
  canvas.height = 120;
  const context = canvas.getContext('2d');
  const url = URL.createObjectURL(file);

  try {
    video.preload = 'auto';
    const metadata = waitForVideo(video, 'loadedmetadata', signal);
    video.src = url;
    await metadata;
    const { duration, videoWidth, videoHeight } = video;
    onMetadata(Number.isFinite(duration) ? duration : null, videoWidth, videoHeight);
    if (!Number.isFinite(duration) || duration < 1 || !videoWidth || !videoHeight) return [];

    const scale = Math.max(canvas.width / videoWidth, canvas.height / videoHeight);
    const width = videoWidth * scale;
    const height = videoHeight * scale;
    const thumbs = [];
    for (let i = 0; i < 12; i++) {
      signal.throwIfAborted();
      const t = duration * (i + 0.5) / 12;
      const frame = waitForVideo(video, 'seeked', signal);
      video.currentTime = t;
      await frame;
      context.drawImage(video, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
      thumbs.push({ t: Number(t.toFixed(1)), url: canvas.toDataURL('image/jpeg') });
    }
    return thumbs;
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
};

export async function readMediaDuration(file, signal) {
  const media = document.createElement('audio');
  const url = URL.createObjectURL(file);
  try {
    media.preload = 'metadata';
    const metadata = waitForVideo(media, 'loadedmetadata', signal);
    media.src = url;
    await metadata;
    return Number.isFinite(media.duration) ? media.duration : null;
  } finally {
    media.removeAttribute('src');
    media.load();
    URL.revokeObjectURL(url);
  }
}
