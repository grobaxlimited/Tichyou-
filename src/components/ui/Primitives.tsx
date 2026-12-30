import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Calculator,
  Camera,
  CheckCircle2,
  Code2,
  FlaskConical,
  Globe,
  GraduationCap,
  Megaphone,
  Music,
  Palette,
  Scissors,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import { apiRequest, compressImageToDataUrl } from '../../lib/api';

export function BrandLogo({
  size = 'md',
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const iconCls = size === 'sm' ? 'w-6 h-6' : size === 'lg' ? 'w-9 h-9' : 'w-7 h-7';
  const textCls = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 select-none ${className}`}>
      <span className="inline-flex items-center justify-center rounded-xl bg-[#F1F6FF] p-1.5 text-[#1769E8]">
        <GraduationCap className={iconCls} strokeWidth={2.2} />
      </span>
      <span className={`${textCls} font-extrabold tracking-tight text-[#172B4D]`}>
        Gro<span className="text-[#1769E8]">baax</span>
      </span>
    </span>
  );
}

export function CategoryIcon({ name, className = 'w-5 h-5' }: { name: string; className?: string }) {
  switch (name) {
    case 'calculator':
      return <Calculator className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'code':
      return <Code2 className={className} />;
    case 'utensils':
      return <Utensils className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'camera':
      return <Camera className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'scissors':
      return <Scissors className={className} />;
    case 'music':
      return <Music className={className} />;
    case 'megaphone':
      return <Megaphone className={className} />;
    case 'flask':
      return <FlaskConical className={className} />;
    default:
      return <BookOpen className={className} />;
  }
}

const AVATAR_TONES = [
  'bg-[#1769E8] text-white',
  'bg-[#0B47A1] text-white',
  'bg-[#1E40AF] text-white',
  'bg-[#1D4ED8] text-white',
  'bg-[#2563EB] text-white',
  'bg-[#172B4D] text-white',
];

function initialsOf(name: string): string {
  const parts = (name || 'U')
    .replace(/^(Mr\.|Mrs\.|Dr\.|Chef|Prof\.)\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function Avatar({
  name,
  src,
  size = 'md',
  className = '',
}: {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const sizes: Record<string, string> = {
    xs: 'w-7 h-7 text-[11px]',
    sm: 'w-9 h-9 text-xs',
    md: 'w-12 h-12 text-sm',
    lg: 'w-16 h-16 text-lg',
    xl: 'w-24 h-24 text-2xl',
  };
  let hash = 0;
  for (let i = 0; i < (name || '').length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_TONES.length;
  }
  const tone = AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizes[size]} rounded-full object-cover shrink-0 border border-[#E2E8F0] ${className}`}
      />
    );
  }
  return (
    <span
      className={`${sizes[size]} ${tone} rounded-full inline-flex items-center justify-center font-bold shrink-0 select-none ${className}`}
      aria-label={name}
    >
      {initialsOf(name)}
    </span>
  );
}

export function StatusText({
  label,
  tone = 'blue',
}: {
  label: string;
  tone?: 'blue' | 'navy' | 'amber' | 'red' | 'slate';
}) {
  const styles: Record<string, string> = {
    blue: 'text-[#0B47A1]',
    navy: 'text-[#172B4D]',
    amber: 'text-[#B45309]',
    red: 'text-[#B91C1C]',
    slate: 'text-[#64748B]',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${styles[tone]}`}>
      {label}
    </span>
  );
}

export function ImageUploadField({
  label,
  value,
  onChange,
  helper,
}: {
  label: string;
  value?: string;
  onChange: (url: string) => void | Promise<void>;
  helper?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');
  const [savedNote, setSavedNote] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [value]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    setSavedNote('');
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setErr('Please choose a PNG, JPEG, or WebP image.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setErr('Image must be smaller than 15 MB.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 1024, 0.84);
      const res = await apiRequest<{ url: string }>('/api/uploads/image', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      await onChange(res.url);
      setImgFailed(false);
      setSavedNote('Photo uploaded and saved.');
    } catch (error: any) {
      setErr(error?.message || 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRemove = async () => {
    setErr('');
    setSavedNote('');
    setUploading(true);
    try {
      await onChange('');
      setImgFailed(false);
    } catch (error: any) {
      setErr(error?.message || 'Could not remove photo.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <label className="block text-sm font-semibold text-[#172B4D] mb-1.5">{label}</label>
      <div className="flex items-center gap-3 flex-wrap">
        {value && !imgFailed ? (
          <img
            src={value}
            alt={label}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-14 h-14 rounded-xl object-cover border border-[#E2E8F0] bg-[#F3F5F8]"
          />
        ) : (
          <div className="w-14 h-14 rounded-xl bg-[#F1F6FF] text-[#1769E8] flex items-center justify-center border border-[#D8E6FF]">
            <Upload className="w-5 h-5" />
          </div>
        )}
        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFile}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#F1F6FF] text-[#0B47A1] hover:bg-[#DCEAFE] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {uploading ? 'Uploading...' : value ? 'Change Image' : 'Upload Image'}
          </button>
          {value && (
            <button
              type="button"
              disabled={uploading}
              onClick={handleRemove}
              className="px-3 py-2 rounded-lg text-sm font-medium text-[#64748B] hover:text-[#172B4D] hover:bg-[#F3F5F8] disabled:opacity-60 cursor-pointer"
            >
              Remove
            </button>
          )}
        </div>
      </div>
      {helper && <p className="text-xs text-[#64748B] mt-1">{helper}</p>}
      {value && imgFailed && !err && (
        <p className="text-xs text-[#B45309] mt-1">
          Previous image file is no longer available. Please upload it again to save it permanently.
        </p>
      )}
      {savedNote && (
        <p className="text-xs text-[#0B47A1] mt-1 inline-flex items-center gap-1 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5" /> {savedNote}
        </p>
      )}
      {err && <p className="text-xs text-[#B91C1C] mt-1">{err}</p>}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#172B4D]/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={`w-full ${maxWidth} bg-white rounded-2xl border border-[#E2E8F0] shadow-xl max-h-[90vh] flex flex-col`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
          <h3 className="text-lg font-bold text-[#172B4D]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F3F5F8] hover:text-[#172B4D]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="text-center py-12 px-6 bg-[#F3F5F8]/60 dark:bg-transparent rounded-2xl border border-[#E2E8F0] dark:border-[#243350]">
      <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F1F6FF] dark:bg-[#111A2E]/80 border border-transparent dark:border-[#243350] text-[#1769E8] dark:text-[#60A5FA] flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="text-base font-bold text-[#172B4D] dark:text-[#EDF2FA]">{title}</h3>
      <p className="text-sm text-[#5A6B85] dark:text-[#93A7C4] mt-1 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
