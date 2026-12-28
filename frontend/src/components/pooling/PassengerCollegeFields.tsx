import { useEffect, useRef, useState } from 'react';
import DocumentCard from '../common/DocumentCard';
import { findColleges } from '../../services/areaSearch';
import { verifyDocumentDetailed } from '../../utils/documentOcr';
import { DocumentUploadError, uploadPrivateDocument } from '../../utils/storageService';
import { isValidUniversityEmail } from '../../services/poolingService';

interface PassengerCollegeFieldsProps {
  showUniversityEmail: boolean;
  showCollegeName: boolean;
  showCollegeIdFront: boolean;
  showCollegeIdBack: boolean;
  universityEmail: string;
  onChangeUniversityEmail: (val: string) => void;
  collegeName: string;
  onChangeCollegeName: (val: string) => void;
  collegeIdFrontUrl: string;
  onChangeCollegeIdFrontUrl: (url: string) => void;
  collegeIdBackUrl: string;
  onChangeCollegeIdBackUrl: (url: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
  onClearError?: () => void;
  idPrefix: string;
}

export default function PassengerCollegeFields({
  showUniversityEmail,
  showCollegeName,
  showCollegeIdFront,
  showCollegeIdBack,
  universityEmail,
  onChangeUniversityEmail,
  collegeName,
  onChangeCollegeName,
  collegeIdFrontUrl,
  onChangeCollegeIdFrontUrl,
  collegeIdBackUrl,
  onChangeCollegeIdBackUrl,
  onUploadingChange,
  onClearError,
  idPrefix,
}: PassengerCollegeFieldsProps) {
  const [collegeSuggestions, setCollegeSuggestions] = useState<string[]>([]);
  const [isSearchingCollege, setIsSearchingCollege] = useState(false);
  const [showCollegeSuggestions, setShowCollegeSuggestions] = useState(false);
  const [isUploadingFront, setIsUploadingFront] = useState(false);
  const [isUploadingBack, setIsUploadingBack] = useState(false);
  const [frontError, setFrontError] = useState('');
  const [backError, setBackError] = useState('');
  const uploadSeqRef = useRef<{ front: number; back: number }>({ front: 0, back: 0 });

  useEffect(() => {
    onUploadingChange?.(isUploadingFront || isUploadingBack);
  }, [isUploadingFront, isUploadingBack, onUploadingChange]);

  useEffect(() => {
    if (!showCollegeName || !showCollegeSuggestions) {
      setCollegeSuggestions([]);
      setIsSearchingCollege(false);
      return;
    }
    const query = collegeName.trim();
    if (query.length < 2) {
      setCollegeSuggestions([]);
      setIsSearchingCollege(false);
      return;
    }

    const controller = new AbortController();
    setIsSearchingCollege(true);
    const timer = setTimeout(async () => {
      try {
        const list = await findColleges(query, controller.signal);
        if (!controller.signal.aborted) {
          setCollegeSuggestions(Array.from(new Set(list)));
        }
      } catch {
        if (!controller.signal.aborted) setCollegeSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setIsSearchingCollege(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [collegeName, showCollegeSuggestions, showCollegeName]);

  const handleUploadCollegeId = async (side: 'front' | 'back', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      if (side === 'front') {
        setFrontError('File exceeds 25MB limit');
        onChangeCollegeIdFrontUrl('');
      } else {
        setBackError('File exceeds 25MB limit');
        onChangeCollegeIdBackUrl('');
      }
      return;
    }
    const seq = ++uploadSeqRef.current[side];
    if (side === 'front') {
      setFrontError('');
      setIsUploadingFront(true);
    } else {
      setBackError('');
      setIsUploadingBack(true);
    }
    onClearError?.();

    const safetyTimer = setTimeout(() => {
      if (uploadSeqRef.current[side] === seq) {
        if (side === 'front') {
          setIsUploadingFront(false);
          setFrontError('Taking too long. Check your internet and try again.');
        } else {
          setIsUploadingBack(false);
          setBackError('Taking too long. Check your internet and try again.');
        }
      }
    }, 25000);

    try {
      const collegeTokens = collegeName.split(/\s+/).filter(w => w.length >= 3);
      const verification = await verifyDocumentDetailed(
        file,
        side === 'front' ? 'COLLEGE_ID_FRONT' : 'COLLEGE_ID_BACK',
        collegeTokens
      );
      if (uploadSeqRef.current[side] !== seq) return;
      if (!verification.valid) {
        if (side === 'front') {
          setFrontError(verification.message);
          onChangeCollegeIdFrontUrl('');
        } else {
          setBackError(verification.message);
          onChangeCollegeIdBackUrl('');
        }
        return;
      }

      const url = await uploadPrivateDocument(file);
      if (uploadSeqRef.current[side] !== seq) return;
      if (side === 'front') {
        onChangeCollegeIdFrontUrl(url);
        setFrontError('');
      } else {
        onChangeCollegeIdBackUrl(url);
        setBackError('');
      }
      onClearError?.();
    } catch (err) {
      if (uploadSeqRef.current[side] !== seq) return;
      if (side === 'front') {
        setFrontError(err instanceof DocumentUploadError ? err.message : 'Image is not clear');
        onChangeCollegeIdFrontUrl('');
      } else {
        setBackError(err instanceof DocumentUploadError ? err.message : 'Image is not clear');
        onChangeCollegeIdBackUrl('');
      }
    } finally {
      clearTimeout(safetyTimer);
      if (uploadSeqRef.current[side] === seq) {
        if (side === 'front') setIsUploadingFront(false);
        else setIsUploadingBack(false);
      }
    }
  };

  const invalidUniFormat =
    universityEmail.includes('@') &&
    /\.[a-z]{2,}$/i.test(universityEmail.trim()) &&
    !isValidUniversityEmail(universityEmail);

  const showIdSection = showCollegeIdFront || showCollegeIdBack;

  return (
    <>
      {showUniversityEmail && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${idPrefix}-uni-email`} className="text-xs font-bold text-white block">
              College Email <span className="text-gray-400">*</span>
            </label>
            <span className="text-[10px] text-gray-400">One-time student verification</span>
          </div>
          <input
            id={`${idPrefix}-uni-email`}
            type="email"
            inputMode="email"
            autoComplete="email"
            value={universityEmail}
            onChange={(e) => {
              onChangeUniversityEmail(e.target.value);
              onClearError?.();
            }}
            className={`w-full bg-[#1A1A1A] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none ${
              invalidUniFormat
                ? 'border border-red-500/80'
                : 'border border-gray-700/80 focus:border-[#2B5CE0]'
            }`}
          />
          {invalidUniFormat && (
            <p className="text-[11px] text-red-400">Enter university mail id.</p>
          )}
        </div>
      )}

      {showCollegeName && (
        <div className="space-y-1.5 relative">
          <label htmlFor={`${idPrefix}-college-name`} className="text-xs font-bold text-white block">
            College / University Name <span className="text-gray-400">*</span>
          </label>
          <input
            id={`${idPrefix}-college-name`}
            type="text"
            value={collegeName}
            onChange={(e) => {
              onChangeCollegeName(e.target.value);
              setShowCollegeSuggestions(true);
              onClearError?.();
            }}
            onFocus={() => setShowCollegeSuggestions(true)}
            onBlur={() => {
              setTimeout(() => setShowCollegeSuggestions(false), 160);
            }}
            placeholder="Enter your college or university name"
            className="w-full bg-[#1A1A1A] border border-gray-700/80 focus:border-[#2B5CE0] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none"
          />
          {showCollegeSuggestions && collegeName.trim().length >= 2 && (isSearchingCollege || collegeSuggestions.length > 0) && (
            <div className="mt-1 bg-[#111111] border border-gray-800 rounded-xl max-h-40 overflow-y-auto divide-y divide-gray-800/70 shadow-2xl">
              {isSearchingCollege ? (
                <div className="px-3 py-2 text-xs text-gray-400">Searching colleges...</div>
              ) : (
                collegeSuggestions.map((collegeOption) => (
                  <button
                    key={collegeOption}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      onChangeCollegeName(collegeOption);
                      setCollegeSuggestions([]);
                      setShowCollegeSuggestions(false);
                      onClearError?.();
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-[#1E1E24] transition-colors"
                  >
                    <div className="text-xs font-semibold text-white truncate">{collegeOption}</div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {showIdSection && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-white block">
                College ID Card <span className="text-gray-400">*</span>
              </span>
              <span className="text-[10px] text-gray-400">Original front &amp; back photos (no xerox)</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {showCollegeIdFront && (
              <DocumentCard
                label="Front" name="College ID front"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                checking={isUploadingFront} done={Boolean(collegeIdFrontUrl)} error={frontError}
                onSelect={(e) => void handleUploadCollegeId('front', e)}
              />
            )}
            {showCollegeIdBack && (
              <DocumentCard
                label="Back" side="back" name="College ID back"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                checking={isUploadingBack} done={Boolean(collegeIdBackUrl)} error={backError}
                onSelect={(e) => void handleUploadCollegeId('back', e)}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}
