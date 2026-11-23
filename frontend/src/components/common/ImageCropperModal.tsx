import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ZoomIn, ZoomOut, RotateCw, RefreshCw, Check, X, Move } from 'lucide-react';

interface ImageCropperModalProps {
  isOpen: boolean;
  imageSrc: string;
  onCropComplete: (croppedDataUrl: string) => void;
  onCancel: () => void;
}

export const ImageCropperModal: React.FC<ImageCropperModalProps> = ({
  isOpen,
  imageSrc,
  onCropComplete,
  onCancel
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [position, setPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const imgRef = useRef<HTMLImageElement>(null);

  // Reset parameters when a new image is loaded
  useEffect(() => {
    if (isOpen && imageSrc) {
      setZoom(1);
      setRotation(0);
      setPosition({ x: 0, y: 0 });
      setNaturalSize({ width: 0, height: 0 });
    }
  }, [isOpen, imageSrc]);

  // Handle Mouse Down
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
  };

  // Handle Touch Start
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      setIsDragging(true);
      setDragStart({
        x: e.touches[0].clientX - position.x,
        y: e.touches[0].clientY - position.y
      });
    }
  };

  // Handle Mouse Move
  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging) return;
    setPosition({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  }, [isDragging, dragStart]);

  // Handle Touch Move
  const handleTouchMove = useCallback((e: TouchEvent) => {
    if (!isDragging || e.touches.length !== 1) return;
    setPosition({
      x: e.touches[0].clientX - dragStart.x,
      y: e.touches[0].clientY - dragStart.y
    });
  }, [isDragging, dragStart]);

  // Handle Mouse/Touch End
  const handleDragEnd = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleDragEnd);
      window.addEventListener('touchmove', handleTouchMove);
      window.addEventListener('touchend', handleDragEnd);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleDragEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleDragEnd);
    };
  }, [isDragging, handleMouseMove, handleTouchMove, handleDragEnd]);

  // Rotate by 90 degrees clockwise
  const handleRotate = () => {
    setRotation((prev) => (prev + 90) % 360);
  };

  // Reset to original position and zoom
  const handleReset = () => {
    setZoom(1);
    setRotation(0);
    setPosition({ x: 0, y: 0 });
  };

  // Apply crop and output high-res canvas (1280x720 16:9)
  const handleApplyCrop = () => {
    if (!containerRef.current || !imgRef.current || naturalSize.width === 0) return;

    const containerRect = containerRef.current.getBoundingClientRect();
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scaleFactor = canvas.width / containerRect.width;

    ctx.save();
    // Fill background with dark grey in case of any transparent/boundary edges
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Move to center of canvas
    ctx.translate(canvas.width / 2, canvas.height / 2);

    // Apply pan offset scaled
    ctx.translate(position.x * scaleFactor, position.y * scaleFactor);

    // Apply rotation
    ctx.rotate((rotation * Math.PI) / 180);

    // Apply zoom
    ctx.scale(zoom, zoom);

    // Compute base covered dimensions
    const imgAspect = naturalSize.width / naturalSize.height;
    let drawWidth: number;
    let drawHeight: number;

    if (imgAspect > 16 / 9) {
      drawHeight = canvas.height;
      drawWidth = drawHeight * imgAspect;
    } else {
      drawWidth = canvas.width;
      drawHeight = drawWidth / imgAspect;
    }

    ctx.drawImage(imgRef.current, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
    ctx.restore();

    const croppedBase64 = canvas.toDataURL('image/jpeg', 0.92);
    onCropComplete(croppedBase64);
  };

  if (!isOpen) return null;

  const imgAspect = naturalSize.width && naturalSize.height ? naturalSize.width / naturalSize.height : 16 / 9;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm animate-in fade-in">
      <div className="bg-[#181818] border border-gray-800 rounded-3xl p-5 max-w-md w-full flex flex-col gap-4 shadow-2xl">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-800 pb-3">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">Crop Shop Photo</h2>
            <p className="text-[11px] text-gray-400">Position photo to fit your listing frame</p>
          </div>
          <button
            onClick={onCancel}
            className="w-8 h-8 rounded-full bg-[#2A2A2A] hover:bg-[#333333] flex items-center justify-center text-gray-300 hover:text-white transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* 16:9 Aspect Video Crop Frame matching uploaded preview */}
        <div className="relative w-full aspect-video rounded-2xl overflow-hidden border-2 border-white/40 bg-gray-950 shadow-inner select-none cursor-grab active:cursor-grabbing">
          
          {/* Interactive Image Viewport */}
          <div
            ref={containerRef}
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
            className="w-full h-full relative flex items-center justify-center overflow-hidden"
          >
            {imageSrc && (
              <img
                key={imageSrc}
                ref={imgRef}
                src={imageSrc}
                alt="Crop preview"
                decoding="async"
                onLoad={({ currentTarget }) => setNaturalSize({
                  width: currentTarget.naturalWidth,
                  height: currentTarget.naturalHeight,
                })}
                draggable={false}
                style={{
                  width: imgAspect > 16 / 9 ? 'auto' : '100%',
                  height: imgAspect > 16 / 9 ? '100%' : 'auto',
                  maxWidth: 'none',
                  maxHeight: 'none',
                  transform: `translate(${position.x}px, ${position.y}px) scale(${zoom}) rotate(${rotation}deg)`,
                  transformOrigin: 'center center',
                  transition: isDragging ? 'none' : 'transform 0.1s ease-out',
                  userSelect: 'none',
                  pointerEvents: 'none'
                }}
                className="object-cover shrink-0"
              />
            )}

            {/* Rule of thirds grid overlay */}
            <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3 border border-white/15">
              <div className="border-r border-b border-white/10" />
              <div className="border-r border-b border-white/10" />
              <div className="border-b border-white/10" />
              <div className="border-r border-b border-white/10" />
              <div className="border-r border-b border-white/10" />
              <div className="border-b border-white/10" />
              <div className="border-r border-white/10" />
              <div className="border-r border-white/10" />
              <div />
            </div>

            {/* Floating Drag Indicator hint */}
            <div className="absolute bottom-2 left-2 pointer-events-none flex items-center gap-1 bg-black/60 backdrop-blur-md px-2 py-0.5 rounded-full text-[10px] text-gray-300 border border-white/10">
              <Move size={10} />
              <span>Drag to position</span>
            </div>
          </div>
        </div>

        {/* Controls: Zoom slider & Rotate */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, +(z - 0.1).toFixed(2)))}
              className="text-gray-400 hover:text-white p-1"
              title="Zoom out"
            >
              <ZoomOut size={16} />
            </button>
            <input
              type="range"
              min="1"
              max="3"
              step="0.05"
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className="flex-1 accent-[#2B5CE0] h-1.5 bg-gray-700 rounded-lg cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, +(z + 0.1).toFixed(2)))}
              className="text-gray-400 hover:text-white p-1"
              title="Zoom in"
            >
              <ZoomIn size={16} />
            </button>
            <span className="text-xs text-gray-400 w-10 text-right font-mono">{zoom.toFixed(1)}x</span>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRotate}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-[#2A2A2A] hover:bg-[#333333] text-gray-300 hover:text-white rounded-xl text-xs font-semibold border border-gray-700 transition-colors"
              >
                <RotateCw size={13} />
                <span>Rotate</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-[#2A2A2A] hover:bg-[#333333] text-gray-300 hover:text-white rounded-xl text-xs font-semibold border border-gray-700 transition-colors"
              >
                <RefreshCw size={13} />
                <span>Reset</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleApplyCrop}
              className="px-5 py-2 bg-[#2B5CE0] hover:bg-[#2550C0] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Check size={14} />
              <span>Crop & Save</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
export default ImageCropperModal;
