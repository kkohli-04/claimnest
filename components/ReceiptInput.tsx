'use client';
import { useEffect, useRef, useState } from 'react';

/** Phone photos are shrunk before upload, so they send quickly and stay readable. */
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  try {
    const image = await createImageBitmap(file);
    const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
    if (scale === 1 && file.size < 800_000 && /jpeg|png|webp/.test(file.type)) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.82));
    return blob ? new File([blob], 'receipt.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file; // the server checks the file and explains if it cannot be used
  }
}

export function ReceiptInput({ hasOne }: { hasOne: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ url: string; name: string; image: boolean } | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);
  return (
    <div className="field">
      <label>
        Receipt
        <span className="hint">{hasOne ? 'Leave empty to keep the receipt you already added.' : 'A photo or PDF of the bill, under 3.5 MB.'}</span>
        <input
          ref={input} type="file" name="receipt" accept="image/*,application/pdf"
          onChange={async (e) => {
            const picked = e.target.files?.[0];
            if (!picked) return setPreview(null);
            const file = await shrink(picked);
            if (file !== picked && input.current) {
              const list = new DataTransfer();
              list.items.add(file);
              input.current.files = list.files;
            }
            setPreview({ url: URL.createObjectURL(file), name: picked.name, image: file.type.startsWith('image/') });
          }}
        />
      </label>
      {preview?.image && <img src={preview.url} alt="The receipt you picked" style={{ maxHeight: 220, maxWidth: '100%', justifySelf: 'start', border: '1px solid var(--line)' }} />}
      {preview && !preview.image && <p className="soft small">{preview.name}</p>}
      {!hasOne && !preview && <label className="tick"><input type="checkbox" name="noReceipt" value="yes" /> I have no receipt</label>}
    </div>
  );
}
