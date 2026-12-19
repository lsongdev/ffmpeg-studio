let id = 0;

export async function probeMedia(ffmpeg, file) {
  const key = 'probe-' + (++id);
  const ext = file.name.match(/\.[a-z0-9]{1,10}$/i)?.[0] || '';
  const filename = 'source' + ext, mountedPath = '/' + key, staged = '/' + key + ext, report = '/' + key + '.json';
  let mounted = false, created = false, copied = false;
  let input = staged;
  try {
    try {
      await ffmpeg.createDir(mountedPath);
      created = true;
      mounted = await ffmpeg.mount('WORKERFS',{files:[new File([file],filename,{type:file.type})]},mountedPath);
      if (mounted) input = mountedPath + '/' + filename;
    } catch { /* Fall back to a bounded copy if this FFmpeg build lacks WorkerFS. */ }
    if (!mounted) {
      if (file.size > 48 * 1024 * 1024) return null;
      await ffmpeg.writeFile(staged,new Uint8Array(await file.arrayBuffer()));
      copied = true;
    }
    await ffmpeg.ffprobe(['-v','error','-show_entries','format=duration:stream=codec_type,width,height,duration',
      '-of','json',input,'-o',report],8000);
    // Some builds return a sentinel even after writing a complete report.
    const raw = await ffmpeg.readFile(report,'utf8');
    const data = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
    const tracks = Array.isArray(data.streams) ? data.streams : [];
    const video = tracks.find((track) => track.codec_type === 'video');
    const times = [data.format?.duration,...tracks.map((track)=>track.duration)].map(Number).filter((v)=>Number.isFinite(v)&&v>0);
    return times.length ? {duration:Math.max(...times),width:video?.width,height:video?.height} : null;
  } catch { return null; }
  finally {
    const cleanup = [ffmpeg.deleteFile(report)];
    if (copied) cleanup.push(ffmpeg.deleteFile(staged));
    if (mounted) cleanup.push(ffmpeg.unmount(mountedPath));
    await Promise.allSettled(cleanup);
    if (created) await Promise.allSettled([ffmpeg.deleteDir(mountedPath)]);
  }
}
