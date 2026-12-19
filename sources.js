import { isAudio } from './operations.js?v=tools';
import { defaults } from './pipeline.js?v=sources';

export function newSource(id, file) {
  const mode = isAudio(file) ? 'audio' : file.type.startsWith('image/') ? 'frame' : 'video';
  return {
    id, file, mode, outputExt: { audio:'m4a', frame:'jpg', video:'mp4' }[mode],
    filename:'', enabled:['trim'], settings:{...defaults},
  };
}

export function removeSource(model, id) {
  const index = model.items.findIndex((source) => source.id === id);
  if (index < 0) return model;
  const items = model.items.filter((source) => source.id !== id);
  const active = model.active === id ? items[Math.min(index,items.length-1)]?.id ?? null : model.active;
  return {items,active};
}
