"use client";

import { useState, useTransition } from "react";
import { uploadImageAction } from "@/app/staff/(admin)/actions";
import { safeImage } from "@/lib/urls";

/** An image address, with an upload button that fills it in. */
export function ImageInput({
  initial,
  uploads,
  ...input
}: {
  initial: string;
  uploads: boolean;
  id: string;
  name: string;
  className: string;
}) {
  const [url, setUrl] = useState(initial);
  const [message, setMessage] = useState<string>();
  const [pending, startTransition] = useTransition();

  function upload(file: File | undefined) {
    if (!file) return;
    setMessage(undefined);
    startTransition(async () => {
      if (file.size > 4 * 1024 * 1024) {
        setMessage("Images must be 4 MB or smaller.");
        return;
      }
      const data = new FormData();
      data.set("file", file);
      try {
        const result = await uploadImageAction(data);
        if ("url" in result && result.url) {
          setUrl(result.url);
          setMessage("Uploaded. Save to use it.");
        } else {
          setMessage(result.error);
        }
      } catch {
        setMessage("The upload failed. Please try again.");
      }
    });
  }

  const preview = safeImage(url);
  return (
    <div className="space-y-2">
      <input {...input} value={url} onChange={(event) => setUrl(event.target.value)} />
      {uploads ? (
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          aria-label="Upload an image"
          disabled={pending}
          onChange={(event) => upload(event.target.files?.[0])}
          className="block text-sm text-muted"
        />
      ) : (
        <p className="text-xs text-muted">
          Uploads need SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. See the README.
        </p>
      )}
      <p role="status" className="text-sm text-muted">
        {pending ? "Uploading…" : message}
      </p>
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element -- admin-only thumbnail
        <img src={preview} alt="Current image" className="max-h-32 rounded-lg" />
      )}
    </div>
  );
}
