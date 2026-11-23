import { useEffect, useRef, useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { uploadMediaToSupabase } from '../../utils/storageService';

interface VehiclePhotoPickerProps {
  photos: string[];
  invalid: boolean;
  onRemove: (index: number) => void;
  onUpload: (urls: string[]) => void;
  onBusyChange: (busy: boolean) => void;
}

export default function VehiclePhotoPicker({ photos, invalid, onRemove, onUpload, onBusyChange }: VehiclePhotoPickerProps) {
  const active = useRef(true);
  const previews = useRef<string[]>([]);
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      previews.current.forEach(url => URL.revokeObjectURL(url));
    };
  }, []);

  async function selectPhotos(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []).slice(0, 10 - photos.length);
    event.currentTarget.value = '';
    if (!files.length || previews.current.length) return;
    const images = files.filter(file => file.type.startsWith('image/') && file.size <= 25 * 1024 * 1024);
    if (!images.length) {
      setError('Choose images under 25 MB.');
      return;
    }

    const urls = images.map(file => URL.createObjectURL(file));
    previews.current = urls;
    setPending(urls);
    setError(images.length < files.length ? 'Some files were skipped. Choose images under 25 MB.' : '');
    onBusyChange(true);

    // Let the browser paint the previews before it starts decoding and resizing the files.
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const uploaded: string[] = [];
    const parallelUploads = 3;
    for (let start = 0; start < images.length && active.current; start += parallelUploads) {
      const batch = images.slice(start, start + parallelUploads);
      const results = await Promise.allSettled(batch.map(file => uploadMediaToSupabase(file, 'vehicles', {
        maxDimension: 1152, quality: 0.78, allowLocalFallback: false,
      })));
      for (const result of results) {
        if (result.status === 'fulfilled') uploaded.push(result.value);
      }
    }
    if (active.current) {
      if (uploaded.length) onUpload(uploaded);
      if (uploaded.length !== images.length) setError('Some photos could not upload. Select them again to retry.');
      setPending([]);
    }
    urls.forEach(url => URL.revokeObjectURL(url));
    previews.current = [];
    onBusyChange(false);
  }

  return (
    <div className={`space-y-3 rounded-2xl border bg-[#111111] p-4 ${invalid ? 'border-red-500/80' : 'border-gray-800'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-white">Vehicle Photos * ({photos.length + pending.length}/10)</span>
        <span className="text-[10px] text-gray-400">4+ recommended</span>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-2">
        {photos.map((url, index) => (
          <div key={`${url}-${index}`} className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-gray-700">
            <img src={url} alt={`Vehicle photo ${index + 1}`} loading="lazy" decoding="async" className="h-full w-full object-cover" />
            <button type="button" onClick={() => onRemove(index)} aria-label={`Remove photo ${index + 1}`} className="absolute right-1 top-1 rounded-full bg-black/80 p-1 text-white">
              <X size={12} />
            </button>
          </div>
        ))}
        {pending.map(url => (
          <div key={url} className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-gray-700">
            <img src={url} alt="Photo preview" decoding="async" className="h-full w-full object-cover" />
            <span className="absolute bottom-1 right-1 rounded-full bg-black/70 p-1 text-white">
              <Loader2 size={14} className="animate-spin" aria-hidden />
            </span>
          </div>
        ))}
        {photos.length < 10 && !pending.length && (
          <label className="flex h-20 w-24 shrink-0 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-700 bg-[#181818] text-gray-400 hover:border-[#2B5CE0]">
            <Plus size={18} />
            <span className="mt-1 text-[10px] font-semibold">Add Photos</span>
            <input type="file" accept="image/*" multiple onChange={selectPhotos} className="sr-only" />
          </label>
        )}
      </div>
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
    </div>
  );
}
