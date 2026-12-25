import { useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { db, result, owned, message } from "./db";

function googlePicture(user: User) {
  const identity = user.identities?.find((i) => i.provider === "google");
  if (
    !identity &&
    user.app_metadata.provider !== "google" &&
    !user.app_metadata.providers?.includes("google")
  )
    return;
  return [
    identity?.identity_data?.picture,
    identity?.identity_data?.avatar_url,
    user.user_metadata.picture,
    user.user_metadata.avatar_url,
  ].find(
    (url): url is string =>
      typeof url === "string" &&
      /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//i.test(url),
  );
}

async function resize(file: File) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error("Choose a JPG, PNG or WebP up to 10 MB.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error("Could not read this image. Try another photo.");
  });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#181732";
    ctx.fillRect(0, 0, 256, 256);
    const { width, height } = bitmap;
    const size = Math.min(width, height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      bitmap,
      (width - size) / 2,
      (height - size) / 2,
      size,
      size,
      0,
      0,
      256,
      256,
    );
    return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
  } finally {
    bitmap.close();
  }
}
const src = (jpeg: string) => "data:image/jpeg;base64," + jpeg;
export function usePhoto(user: User) {
  const key = ["photo", user.id];
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const row = await result(
        db()
          .from("profile_photos")
          .select("owner_id,jpeg")
          .eq("owner_id", user.id)
          .maybeSingle<{ owner_id: string; jpeg: string }>(),
      );
      return row ? owned(row, user.id).jpeg : null;
    },
    retry: 1,
    gcTime: 0,
  });
  const [failed, setFailed] = useState("");
  const google = googlePicture(user);
  const url = query.data
    ? src(query.data)
    : query.isPending
      ? undefined
      : google;
  async function save(jpeg: string | null) {
    const table = db().from("profile_photos");
    await result(
      jpeg
        ? table.upsert({ owner_id: user.id, jpeg })
        : table.delete().eq("owner_id", user.id),
    );
    await cache.cancelQueries({ queryKey: key });
    cache.setQueryData(key, jpeg);
    setFailed("");
  }
  return {
    url: url !== failed ? url : undefined,
    onError: () => setFailed(url || ""),
    custom: !!query.data,
    google,
    save,
    query,
  };
}
export function PhotoEditor({
  photo,
  name,
  email,
}: {
  photo: ReturnType<typeof usePhoto>;
  name: string;
  email?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setStatus("");
    try {
      await fn();
    } catch (e) {
      setStatus(message(e));
    } finally {
      setBusy(false);
    }
  }
  const url = preview ? src(preview) : photo.url;
  return (
    <div className="profile-id">
      <span aria-hidden="true">
        {url ? (
          <img
            className="portrait"
            src={url}
            alt=""
            referrerPolicy="no-referrer"
            onError={photo.onError}
          />
        ) : (
          name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => Array.from(p)[0])
            .join("")
            .toUpperCase()
        )}
      </span>
      <div className="min-w-0">
        <h3>{name}</h3>
        <p>{email}</p>
        <input
          type="file"
          hidden
          ref={input}
          aria-label="Profile picture"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void act(async () => setPreview(await resize(file)));
          }}
        />
        <div className="photo-actions">
          {preview ? (
            <>
              <button
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    await photo.save(preview);
                    setPreview("");
                    setStatus("Photo saved.");
                  })
                }
              >
                Save photo
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  setPreview("");
                  setStatus("");
                }}
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                disabled={busy || photo.query.isPending}
                onClick={() => input.current?.click()}
              >
                <Camera size={15} />
                {url || photo.custom ? "Change photo" : "Upload photo"}
              </button>
              {photo.custom && (
                <button
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      await photo.save(null);
                      setStatus("Custom photo removed.");
                    })
                  }
                >
                  {photo.google ? "Use Google photo" : "Remove photo"}
                </button>
              )}
            </>
          )}
        </div>
        {photo.query.isError && (
          <button onClick={() => photo.query.refetch()}>
            Retry loading photo
          </button>
        )}
        {(busy || status) && (
          <p role="status">{busy ? "Updating photo…" : status}</p>
        )}
      </div>
    </div>
  );
}
