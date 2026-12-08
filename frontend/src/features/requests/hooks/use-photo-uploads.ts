import { useEffect, useRef, useState } from 'react';
import { requestsApi } from '../api/requests-api';
import { session, toApiError } from '../../../services/api-client';
import { useQueryClient } from '@tanstack/react-query';
import type { Attachment } from '../types';
export interface PhotoUpload {
  key: number;
  file: File;
  state: 'selected' | 'uploading' | 'uploaded' | 'failed';
  percent: number;
  error?: string;
  attachment?: Attachment;
}
const configuredLimit = (value: unknown, fallback: number, max: number) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= max
    ? parsed
    : fallback;
};
export const photoLimits = {
  bytes: configuredLimit(
    import.meta.env.VITE_PHOTO_MAX_BYTES,
    5242880,
    20971520,
  ),
  files: configuredLimit(import.meta.env.VITE_PHOTO_MAX_FILES, 20, 100),
};
export function usePhotoUploads(
  purpose: 'ISSUE_PHOTO' | 'REPAIR_EVIDENCE' = 'ISSUE_PHOTO',
) {
  const cache = useQueryClient();
  const [photos, setPhotos] = useState<PhotoUpload[]>([]);
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const inFlight = useRef(new Set<number>());
  const active = useRef(true);
  const startingToken = useRef(session.token());
  const controllers = useRef(new Map<number, AbortController>());
  useEffect(() => {
    active.current = true;
    const pending = controllers.current;
    return () => {
      active.current = false;
      pending.forEach((controller) => controller.abort());
    };
  }, []);
  function select(files: FileList | File[]) {
    const selected = Array.from(files);
    setError('');
    if (
      selected.some(
        (file) =>
          !['image/jpeg', 'image/png'].includes(file.type) ||
          file.size === 0 ||
          file.size > photoLimits.bytes,
      )
    ) {
      setError(
        `Choose nonempty JPEG or PNG files up to ${photoLimits.bytes / 1048576} MB each.`,
      );
      return;
    }
    if (photos.length + selected.length > photoLimits.files) {
      setError(`Select at most ${photoLimits.files} photos.`);
      return;
    }
    const additions = selected.map((file) => ({
      key: ++sequence.current,
      file,
      state: 'selected' as const,
      percent: 0,
    }));
    setPhotos((previous) => [...previous, ...additions]);
  }
  async function upload(id: number, photo: PhotoUpload) {
    if (!active.current || session.token() !== startingToken.current) return;
    if (inFlight.current.has(photo.key) || photo.state === 'uploaded') return;
    inFlight.current.add(photo.key);
    const controller = new AbortController();
    controllers.current.set(photo.key, controller);
    const update = (patch: Partial<PhotoUpload>) => {
      if (!active.current) return;
      setPhotos((previous) =>
        previous.map((item) =>
          item.key === photo.key ? { ...item, ...patch } : item,
        ),
      );
    };
    update({ state: 'uploading', error: undefined, percent: 0 });
    try {
      const attachment = await requestsApi.upload(
        id,
        photo.file,
        (percent) => update({ percent }),
        controller.signal,
        purpose,
      );
      if (!active.current || session.token() !== startingToken.current) return;
      update({ state: 'uploaded', percent: 100, attachment });
      await cache.invalidateQueries({
        queryKey: ['requests', id, 'attachments'],
      });
    } catch (caught) {
      update({
        state: 'failed',
        error: `${toApiError(caught).message} An interrupted response may have saved the photo; check the gallery before retrying.`,
      });
    } finally {
      inFlight.current.delete(photo.key);
      controllers.current.delete(photo.key);
    }
  }
  return {
    photos,
    error,
    select,
    remove: (key: number) =>
      setPhotos((previous) => previous.filter((item) => item.key !== key)),
    upload,
    busy: photos.some((photo) => photo.state === 'uploading'),
  };
}
