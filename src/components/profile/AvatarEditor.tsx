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
  {
    id: 'none',
    name: 'No frame',
    svg: '',
    previewColor: 'transparent',
  },
  {
    id: 'open-to-work',
    name: 'Open to opportunities',
    svg: `
      <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
            <feMerge>
              <feMergeNode in="coloredBlur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        <circle cx="100" cy="100" r="95" fill="none" stroke="#0077B5" stroke-width="8" filter="url(#glow)"/>
        <circle cx="100" cy="100" r="88" fill="none" stroke="#00A0DC" stroke-width="3" opacity="0.6"/>
        <rect x="25" y="155" width="150" height="28" rx="14" fill="#0077B5"/>
        <text x="100" y="174" text-anchor="middle" fill="white" font-size="14" font-weight="600" font-family="system-ui, sans-serif">Open to work</text>
        <circle cx="50" cy="169" r="3" fill="#00A0DC"/>
        <circle cx="150" cy="169" r="3" fill="#00A0DC"/>
      </svg>
    `,
    previewColor: '#0077B5',
  },
  {
    id: 'hiring',
    name: 'Hiring',
    svg: `
      <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="glowGreen" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
            <feMerge>
              <feMergeNode in="coloredBlur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        <circle cx="100" cy="100" r="95" fill="none" stroke="#057A55" stroke-width="8" filter="url(#glowGreen)"/>
        <circle cx="100" cy="100" r="88" fill="none" stroke="#0A9E6B" stroke-width="3" opacity="0.6"/>
        <rect x="35" y="155" width="130" height="28" rx="14" fill="#057A55"/>
        <text x="100" y="174" text-anchor="middle" fill="white" font-size="14" font-weight="600" font-family="system-ui, sans-serif">We're hiring</text>
        <circle cx="50" cy="169" r="3" fill="#0A9E6B"/>
        <circle cx="150" cy="169" r="3" fill="#0A9E6B"/>
      </svg>
    `,
    previewColor: '#057A55',
  },
  {
    id: 'certified',
    name: 'Certified',
    svg: `
      <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="glowGold" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
            <feMerge>
              <feMergeNode in="coloredBlur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        <circle cx="100" cy="100" r="95" fill="none" stroke="#C62C3B" stroke-width="8" filter="url(#glowGold)"/>
        <circle cx="100" cy="100" r="88" fill="none" stroke="#8F1623" stroke-width="3" opacity="0.6"/>
        <rect x="30" y="155" width="140" height="28" rx="14" fill="#C62C3B"/>
        <text x="100" y="174" text-anchor="middle" fill="white" font-size="14" font-weight="600" font-family="system-ui, sans-serif">Certified</text>
        <circle cx="50" cy="169" r="3" fill="#FFF7F6"/>
        <circle cx="150" cy="169" r="3" fill="#FFF7F6"/>
      </svg>
    `,
    previewColor: '#C62C3B',
  },
  {
    id: 'mentor',
    name: 'Mentor',
    svg: `
      <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="glowPurple" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
            <feMerge>
              <feMergeNode in="coloredBlur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        <circle cx="100" cy="100" r="95" fill="none" stroke="#7C3AED" stroke-width="8" filter="url(#glowPurple)"/>
        <circle cx="100" cy="100" r="88" fill="none" stroke="#A855F7" stroke-width="3" opacity="0.6"/>
        <rect x="35" y="155" width="130" height="28" rx="14" fill="#7C3AED"/>
        <text x="100" y="174" text-anchor="middle" fill="white" font-size="14" font-weight="600" font-family="system-ui, sans-serif">Mentor</text>
        <circle cx="50" cy="169" r="3" fill="#A855F7"/>
        <circle cx="150" cy="169" r="3" fill="#A855F7"/>
      </svg>
    `,
    previewColor: '#7C3AED',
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
    ctx.beginPath();
    ctx.arc(PREVIEW_SIZE / 2, PREVIEW_SIZE / 2, PREVIEW_SIZE / 2 - 2, 0, Math.PI * 2);
    ctx.clip();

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

  const zoomIn = () => setCrop(c => ({ ...c, scale: Math.min(c.scale * 1.1, 3) }));
  const zoomOut = () => setCrop(c => ({ ...c, scale: Math.max(c.scale / 1.1, 0.5) }));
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
      ctx.beginPath();
      ctx.arc(CANVAS_SIZE / 2, CANVAS_SIZE / 2, CANVAS_SIZE / 2, 0, Math.PI * 2);
      ctx.clip();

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
              <p className="text-caption text-muted text-center">Drag image to reposition • Use controls below to zoom, rotate, or reset</p>
              
              {/* Large preview canvas */}
              <div className="relative">
                <canvas
                  ref={previewCanvasRef}
                  width={PREVIEW_SIZE}
                  height={PREVIEW_SIZE}
                  className="rounded-full bg-subtle shadow-lg"
                />
                {/* Zoom indicator */}
                {crop.scale !== 1 && (
                  <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-1 bg-black/70 text-white text-xs rounded-full">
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
                  <span className="text-body-s text-ink min-w-[3rem] text-center">{Math.round(crop.scale * 100)}%</span>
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