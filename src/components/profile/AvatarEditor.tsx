import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Icon, Modal } from '../../components/ui';
import { cx } from '../../lib/cx';
import { uploadProfilePhoto, profilePhotoUrl, removeProfilePhoto } from '../../lib/storage';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/authContext';

type Template = {
  id: string;
  name: string;
  svg: string;
  previewColor: string;
};

const TEMPLATES: Template[] = [
  { id: 'none', name: 'No frame', svg: '', previewColor: 'transparent' },
  {
    id: 'admin',
    name: 'Admin',
    previewColor: '#8F1623',
    svg: `
      <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
        <circle cx="100" cy="100" r="95" fill="none" stroke="#8F1623" stroke-width="10"/>
        <circle cx="100" cy="100" r="86" fill="none" stroke="#C9A24D" stroke-width="2" opacity="0.85"/>
        <rect x="30" y="156" width="140" height="28" rx="14" fill="#8F1623"/>
        <text x="100" y="175" text-anchor="middle" fill="white" font-size="14" font-weight="600" font-family="system-ui, sans-serif">Admin</text>
      </svg>
    `,
  },
  {
    id: 'trainer',
    name: 'Trainer',
    previewColor: '#C62C3B',
    svg: `
      <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
        <circle cx="100" cy="100" r="95" fill="none" stroke="#C62C3B" stroke-width="10"/>
        <circle cx="100" cy="100" r="86" fill="none" stroke="#F5B7BC" stroke-width="2" opacity="0.85"/>
        <rect x="25" y="156" width="150" height="28" rx="14" fill="#C62C3B"/>
        <text x="100" y="175" text-anchor="middle" fill="white" font-size="14" font-weight="600" font-family="system-ui, sans-serif">Trainer</text>
      </svg>
    `,
  },
  {
    id: 'trainee',
    name: 'Trainee',
    previewColor: '#BF5A2A',
    svg: `
      <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
        <circle cx="100" cy="100" r="95" fill="none" stroke="#BF5A2A" stroke-width="10"/>
        <circle cx="100" cy="100" r="86" fill="none" stroke="#F3C49A" stroke-width="2" opacity="0.9"/>
        <rect x="25" y="156" width="150" height="28" rx="14" fill="#BF5A2A"/>
        <text x="100" y="175" text-anchor="middle" fill="white" font-size="14" font-weight="600" font-family="system-ui, sans-serif">Trainee</text>
      </svg>
    `,
  },
  {
    id: 'mentor',
    name: 'Mentor',
    previewColor: '#5B21B6',
    svg: `
      <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
        <circle cx="100" cy="100" r="95" fill="none" stroke="#5B21B6" stroke-width="10"/>
        <circle cx="100" cy="100" r="86" fill="none" stroke="#C4B5FD" stroke-width="2" opacity="0.9"/>
        <rect x="25" y="156" width="150" height="28" rx="14" fill="#5B21B6"/>
        <text x="100" y="175" text-anchor="middle" fill="white" font-size="14" font-weight="600" font-family="system-ui, sans-serif">Mentor</text>
      </svg>
    `,
  },
  {
    id: 'learner',
    name: 'Learner',
    previewColor: '#2F8F5B',
    svg: `
      <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
        <circle cx="100" cy="100" r="95" fill="none" stroke="#2F8F5B" stroke-width="10"/>
        <circle cx="100" cy="100" r="86" fill="none" stroke="#A7F3D0" stroke-width="2" opacity="0.9"/>
        <rect x="25" y="156" width="150" height="28" rx="14" fill="#2F8F5B"/>
        <text x="100" y="175" text-anchor="middle" fill="white" font-size="14" font-weight="600" font-family="system-ui, sans-serif">Learner</text>
      </svg>
    `,
  },
  {
    id: 'administrator',
    name: 'Administrator',
    previewColor: '#54101C',
    svg: `
      <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
        <circle cx="100" cy="100" r="95" fill="none" stroke="#54101C" stroke-width="12"/>
        <circle cx="100" cy="100" r="85" fill="none" stroke="#C9A24D" stroke-width="4"/>
        <rect x="14" y="156" width="172" height="28" rx="14" fill="#54101C"/>
        <text x="100" y="175" text-anchor="middle" fill="#C9A24D" font-size="13" font-weight="600" font-family="system-ui, sans-serif">Administrator</text>
      </svg>
    `,
  },
];
const CANVAS_SIZE = 400;
const PREVIEW_SIZE = 280;

export function AvatarEditor({
  onSaved,
}: {
  onSaved?: (avatarUrl: string, template: string) => void;
}) {
  const { state, refresh } = useAuth();
  const userId = state.status === 'authenticated' ? state.profile.id : '';
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [template, setTemplate] = useState<string>('none');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const [cropperImg, setCropperImg] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0, width: 1, height: 1, scale: 1, rotation: 0 });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cropperAreaRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    supabase.from('profiles').select('avatar_url, avatar_template').eq('id', userId).maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data) {
          if (data.avatar_url) setAvatarUrl(profilePhotoUrl(data.avatar_url));
          if (data.avatar_template) setTemplate(data.avatar_template);
        }
      });
    return () => { cancelled = true; };
  }, [userId]);

  // Cleanup object URL on unmount
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const drawPreview = useCallback(() => {
    const canvas = previewCanvasRef.current;
    const img = cropperImg;
    if (!canvas || !img) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = PREVIEW_SIZE;
    canvas.height = PREVIEW_SIZE;
    ctx.clearRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);

    const imgW = img.naturalWidth;
    const imgH = img.naturalHeight;
    const cropW = imgW * crop.width;
    const cropH = imgH * crop.height;
    const cropX = imgW * crop.x;
    const cropY = imgH * crop.y;

    ctx.save();
    ctx.translate(PREVIEW_SIZE / 2, PREVIEW_SIZE / 2);
    ctx.rotate(crop.rotation);
    ctx.scale(crop.scale, crop.scale);
    ctx.drawImage(
      img,
      cropX, cropY, cropW, cropH,
      -PREVIEW_SIZE / 2, -PREVIEW_SIZE / 2, PREVIEW_SIZE, PREVIEW_SIZE
    );
    ctx.restore();

    const tpl = TEMPLATES.find(t => t.id === template);
    if (tpl && tpl.svg) {
      const overlayImg = new Image();
      overlayImg.onload = () => {
        ctx.drawImage(overlayImg, 0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
      };
      overlayImg.src = 'data:image/svg+xml;base64,' + btoa(tpl.svg);
    }
  }, [cropperImg, crop, template]);

  useEffect(() => {
    drawPreview();
  }, [drawPreview]);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setUploading(true);

    // Validate file type first
    const validTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!validTypes.includes(file.type)) {
      setError('Please select a valid image file (PNG, JPG, WebP, or GIF)');
      setUploading(false);
      return;
    }

    // Validate file size (5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('File size must be less than 5 MB');
      setUploading(false);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        // Revoke previous object URL if any
        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
        }
        objectUrlRef.current = e.target?.result as string;
        
        setCropperImg(img);
        const minDim = Math.min(img.naturalWidth, img.naturalHeight);
        setCrop({
          x: (img.naturalWidth - minDim) / (2 * img.naturalWidth),
          y: (img.naturalHeight - minDim) / (2 * img.naturalHeight),
          width: minDim / img.naturalWidth,
          height: minDim / img.naturalHeight,
          scale: 1,
          rotation: 0,
        });
        setIsOpen(true);
        setUploading(false);
      };
      img.onerror = () => {
        setError('Failed to load image. Please try a different file.');
        setUploading(false);
      };
      img.src = e.target?.result as string;
    };
    reader.onerror = () => {
      setError('Failed to read file. Please try again.');
      setUploading(false);
    };
    reader.readAsDataURL(file);
  };

  const minScale = 0.5;
  const maxScale = 3;

  function clampScale(value: number) {
    if (!Number.isFinite(value)) return 1;
    return Math.min(maxScale, Math.max(minScale, value));
  }

  const zoomIn = () => setCrop(c => ({ ...c, scale: Math.min(Number((c.scale + 0.1).toFixed(2)), maxScale) }));
  const zoomOut = () => setCrop(c => ({ ...c, scale: Math.max(Number((c.scale - 0.1).toFixed(2)), minScale) }));
  const setZoom = (percent: number) =>
    setCrop(c => ({ ...c, scale: clampScale(Math.round(percent) / 100) }));
  const rotateLeft = () => setCrop(c => ({ ...c, rotation: c.rotation - Math.PI / 2 }));
  const rotateRight = () => setCrop(c => ({ ...c, rotation: c.rotation + Math.PI / 2 }));
  const resetCrop = () => {
    if (!cropperImg) return;
    const minDim = Math.min(cropperImg.naturalWidth, cropperImg.naturalHeight);
    setCrop({
      x: (cropperImg.naturalWidth - minDim) / (2 * cropperImg.naturalWidth),
      y: (cropperImg.naturalHeight - minDim) / (2 * cropperImg.naturalHeight),
      width: minDim / cropperImg.naturalWidth,
      height: minDim / cropperImg.naturalHeight,
      scale: 1,
      rotation: 0,
    });
  };

  // Non-passive wheel listener: scroll up zooms in, scroll down zooms out.
  useEffect(() => {
    if (!isOpen) return;
    const onWheel = (event: WheelEvent) => {
      const container = cropperAreaRef.current;
      if (!container || !container.contains(event.target as Node)) return;
      event.preventDefault();
      const delta = event.deltaY < 0 ? 0.1 : event.deltaY > 0 ? -0.1 : 0;
      if (delta === 0) return;
      setCrop(c => ({
        ...c,
        scale: Math.min(maxScale, Math.max(minScale, Number((c.scale + delta).toFixed(2)))),
      }));
    };
    window.addEventListener('wheel', onWheel, { passive: false, capture: true });
    return () => window.removeEventListener('wheel', onWheel, { capture: true });
  }, [isOpen]);

  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; cropX: number; cropY: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 && event.button !== 2) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      cropX: crop.x,
      cropY: crop.y,
    };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !cropperImg) return;
    const dx = (event.clientX - drag.startX) / PREVIEW_SIZE;
    const dy = (event.clientY - drag.startY) / PREVIEW_SIZE;
    setCrop(c => ({
      ...c,
      x: Math.min(1 - c.width, Math.max(0, drag.cropX + dx)),
      y: Math.min(1 - c.height, Math.max(0, drag.cropY + dy)),
    }));
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }
  const handleSave = async () => {
    if (!userId || !cropperImg) return;
    setSaving(true);
    setError(null);

    try {
      const outputCanvas = document.createElement('canvas');
      outputCanvas.width = CANVAS_SIZE;
      outputCanvas.height = CANVAS_SIZE;
      const ctx = outputCanvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable');

      const imgW = cropperImg.naturalWidth;
      const imgH = cropperImg.naturalHeight;
      const cropW = imgW * crop.width;
      const cropH = imgH * crop.height;
      const cropX = imgW * crop.x;
      const cropY = imgH * crop.y;

      ctx.save();
      ctx.translate(CANVAS_SIZE / 2, CANVAS_SIZE / 2);
      ctx.rotate(crop.rotation);
      ctx.scale(crop.scale, crop.scale);
      ctx.drawImage(
        cropperImg,
        cropX, cropY, cropW, cropH,
        -CANVAS_SIZE / 2, -CANVAS_SIZE / 2, CANVAS_SIZE, CANVAS_SIZE
      );
      ctx.restore();

      const tpl = TEMPLATES.find(t => t.id === template);
      if (tpl && tpl.svg) {
        const svgImg = new Image();
        await new Promise<void>((resolve) => {
          svgImg.onload = () => {
            ctx.drawImage(svgImg, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
            resolve();
          };
          svgImg.src = 'data:image/svg+xml;base64,' + btoa(tpl.svg);
        });
      }

      const blob = await new Promise<Blob>((resolve) => {
        outputCanvas.toBlob(b => resolve(b!), 'image/png', 0.92);
      });

      const file = new File([blob], 'avatar.png', { type: 'image/png' });
      const path = await uploadProfilePhoto(userId, file);

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: path, avatar_template: template === 'none' ? null : template })
        .eq('id', userId);

      if (updateError) throw updateError;

      const newUrl = profilePhotoUrl(path) as string;
      setAvatarUrl(newUrl);
      setIsOpen(false);
      setCropperImg(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await refresh();
      onSaved?.(newUrl, template);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save avatar');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    if (!userId) return;
    setSaving(true);
    try {
      if (avatarUrl) {
        const path = avatarUrl.split('/profile-photos/')[1];
        if (path) await removeProfilePhoto(path);
      }
      await supabase.from('profiles').update({ avatar_url: null, avatar_template: null }).eq('id', userId);
      setAvatarUrl(null);
      setTemplate('none');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove avatar');
    } finally {
      setSaving(false);
    }
  };

  const currentTemplate = TEMPLATES.find(t => t.id === template);

  return (
    <div className="flex flex-col gap-4">
      {/* Current avatar display - compact horizontal layout */}
      <div className="flex items-center gap-4 p-4 bg-surface rounded-xl border border-line">
        <div className="relative size-20 shrink-0">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt="Current avatar"
              className="size-full rounded-full object-cover ring-2 ring-brand-soft"
            />
          ) : (
            <div className="size-full rounded-full bg-brand-soft flex items-center justify-center ring-2 ring-brand-soft">
              <Icon name="user" size={32} className="text-accent" />
            </div>
          )}
          {currentTemplate && currentTemplate.id !== 'none' && (
            <div className="absolute inset-0 rounded-full" style={{
              backgroundImage: `url('data:image/svg+xml;base64,${btoa(currentTemplate.svg)}')`,
              backgroundSize: 'cover',
              pointerEvents: 'none',
            }} />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-label-m text-ink font-medium">Profile photo</p>
          <p className="text-caption text-muted">
            {avatarUrl ? 'Photo uploaded' : 'No photo yet'}
          </p>
          {currentTemplate && currentTemplate.id !== 'none' && (
            <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 text-xs text-brand bg-brand-soft rounded-full">
              <Icon name="award" size={10} />
              {currentTemplate.name}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button 
            onClick={() => fileInputRef.current?.click()} 
            disabled={uploading || saving}
            leftIcon={<Icon name="upload" size={16} />}
          >
            {avatarUrl ? 'Change' : 'Upload'}
          </Button>
          {avatarUrl && (
            <Button variant="ghost" onClick={handleRemove} disabled={saving} leftIcon={<Icon name="trash" size={16} />}>
              Remove
            </Button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleFileSelect}
        className="hidden"
      />

      {error && (
        <div role="alert" className="flex gap-2 rounded-md border border-danger bg-danger/5 p-3 text-caption text-danger">
          <Icon name="alert" size={16} className="shrink-0" />
          {error}
        </div>
      )}

      {/* Cropper Modal - Clean layout */}
      <Modal open={isOpen} onClose={() => setIsOpen(false)} title="Edit photo" size="xl">
        <div className="flex flex-col gap-0">
          {/* Main cropper area */}
          <div className="flex flex-col lg:flex-row gap-4 p-4 lg:p-6">
            {/* Left: Cropper preview */}
            <div className="flex-1 flex flex-col items-center gap-4 min-w-0">
              <p className="text-center text-caption text-muted">
                Scroll up/down to zoom • Right-click or drag to reposition square crop
              </p>

              {/* Square crop frame with rule-of-thirds guide and corner handles */}
              <div
                ref={cropperAreaRef}
                className={cx(
                  'relative aspect-square w-full max-w-[320px] touch-none overflow-hidden rounded-md border border-line bg-subtle shadow-lg select-none',
                  dragging ? 'cursor-grabbing' : 'cursor-grab',
                )}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
              >
                <canvas
                  ref={previewCanvasRef}
                  width={PREVIEW_SIZE}
                  height={PREVIEW_SIZE}
                  className="block size-full rounded-md object-contain"
                />
                <div className="pointer-events-none absolute inset-0 rounded-md" aria-hidden="true">
                  <div className="absolute inset-y-0 left-1/3 w-px bg-white/45" />
                  <div className="absolute inset-y-0 left-2/3 w-px bg-white/45" />
                  <div className="absolute inset-x-0 top-1/3 h-px bg-white/45" />
                  <div className="absolute inset-x-0 top-2/3 h-px bg-white/45" />
                  <span className="absolute left-1 top-1 size-4 rounded-tl-sm border-l-2 border-t-2 border-white/90" />
                  <span className="absolute right-1 top-1 size-4 rounded-tr-sm border-r-2 border-t-2 border-white/90" />
                  <span className="absolute bottom-1 left-1 size-4 rounded-bl-sm border-b-2 border-l-2 border-white/90" />
                  <span className="absolute bottom-1 right-1 size-4 rounded-br-sm border-b-2 border-r-2 border-white/90" />
                </div>
                {crop.scale !== 1 && (
                  <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-2 py-1 text-xs text-white">
                    {Math.round(crop.scale * 100)}%
                  </div>
                )}
              </div>
              {/* Crop controls - organized in a clean row */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <div className="flex items-center gap-1 px-3 py-1 bg-subtle rounded-lg border border-line">
                  <Button size="sm" variant="ghost" onClick={zoomOut} className="h-8 w-8 p-0" aria-label="Zoom out">
                    <Icon name="minus" size={16} />
                  </Button>
                  <input
                    aria-label="Zoom percentage"
                    type="number"
                    min={50}
                    max={300}
                    step={5}
                    value={Math.round(crop.scale * 100)}
                    onChange={(e) => {
                      const value = Number(e.target.value);
                      if (Number.isFinite(value)) setZoom(value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        setZoom(Number(e.currentTarget.value));
                        e.currentTarget.blur();
                      }
                    }}
                    onBlur={(e) => setZoom(Number(e.target.value))}
                    className="w-16 bg-transparent text-center text-body-s text-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <span className="text-caption text-muted">%</span>
                  <Button size="sm" variant="ghost" onClick={zoomIn} className="h-8 w-8 p-0" aria-label="Zoom in">
                    <Icon name="plus" size={16} />
                  </Button>
                </div>
                <div className="w-px h-8 bg-line" />
                <Button size="sm" variant="secondary" onClick={rotateLeft} className="gap-1" aria-label="Rotate left">
                  <Icon name="rotateCcw" size={16} />
                  <span className="hidden sm:inline">Rotate left</span>
                </Button>
                <Button size="sm" variant="secondary" onClick={rotateRight} className="gap-1" aria-label="Rotate right">
                  <Icon name="rotateCw" size={16} />
                  <span className="hidden sm:inline">Rotate right</span>
                </Button>
                <div className="w-px h-8 bg-line" />
                <Button size="sm" variant="secondary" onClick={resetCrop} className="gap-1" aria-label="Reset crop">
                  <Icon name="refreshCw" size={16} />
                  <span className="hidden sm:inline">Reset</span>
                </Button>
              </div>
            </div>

            {/* Right: Template selector */}
            <div className="lg:w-72 shrink-0 flex flex-col gap-4 border-l border-line lg:border-l lg:pl-6 lg:py-2">
              <div>
                <p className="text-label-m text-ink font-medium">Frame overlay</p>
                <p className="text-caption text-muted mt-0.5">Choose a frame to overlay on your photo</p>
              </div>
              <div className="flex flex-col gap-2">
                {TEMPLATES.map(tpl => (
                  <button
                    key={tpl.id}
                    onClick={() => setTemplate(tpl.id)}
                    className={cx(
                      'relative p-3 rounded-xl border-2 transition-all text-left group',
                      template === tpl.id
                        ? 'border-accent bg-brand-soft/30 shadow-sm'
                        : 'border-line hover:border-accent/50 hover:bg-subtle/50'
                    )}
                    style={{ backgroundColor: tpl.id === 'none' ? 'transparent' : tpl.previewColor + '08' }}
                  >
                    <div className="flex items-center gap-3">
                      {/* Template preview */}
                      <div className="size-14 shrink-0 rounded-full relative bg-surface border border-line flex items-center justify-center overflow-hidden group-hover:scale-105 transition-transform">
                        {tpl.id !== 'none' && (
                          <div className="absolute inset-0" style={{
                            backgroundImage: `url('data:image/svg+xml;base64,${btoa(tpl.svg)}')`,
                            backgroundSize: 'cover',
                          }} />
                        )}
                        {tpl.id === 'none' && (
                          <Icon name="x" size={18} className="text-muted" />
                        )}
                      </div>
                      <span className="text-body-s text-ink font-medium flex-1 truncate">{tpl.name}</span>
                    </div>
                    {template === tpl.id && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        <Icon name="check" size={18} className="text-accent" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Modal footer */}
          <div className="flex justify-end gap-3 px-4 lg:px-6 py-4 border-t border-line bg-surface/50">
            <Button variant="secondary" onClick={() => setIsOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving || !cropperImg} className="min-w-[140px]">
              {saving ? 'Saving…' : 'Save photo'}
            </Button>
          </div>
        </div>
      </Modal>

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}