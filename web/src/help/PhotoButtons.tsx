import { useRef } from 'react';

interface Props {
  // Said on the button that opens the camera, and on the one that opens the files.
  take: string;
  choose: string;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
  // Called in place of opening the picker, while there is nothing to send a photo to.
  instead?: () => void;
}

// A phone gets a button straight to its camera. Both open the browser's own picker, so no permission
// is asked for and no camera runs on this page.
export function PhotoButtons({ take, choose, disabled, onFiles, instead }: Props) {
  const camera = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const picked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = [...(e.target.files ?? [])];
    // So that the same photo can be picked again.
    e.target.value = '';
    if (chosen.length) onFiles(chosen);
  };
  return (
    <div className="photo-buttons">
      <button type="button" className="btn photo-take" disabled={disabled} onClick={() => (instead ? instead() : camera.current?.click())}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="M4 8h3.2L9 5.5h6L16.8 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="12" cy="13" r="3.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
        </svg>
        {take}
      </button>
      <button type="button" className="btn" disabled={disabled} onClick={() => (instead ? instead() : files.current?.click())}>
        {choose}
      </button>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label={take} onChange={picked} />
      <input ref={files} type="file" accept="image/*" multiple hidden aria-label={choose} onChange={picked} />
    </div>
  );
}
