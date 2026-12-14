import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

const BASE = '/ghost/api/admin';

/** Zugriff auf die Admin-API von Ghost. Gleiche Domain, Anmeldung über das Ghost-Sitzungs-Cookie. */
@Injectable({ providedIn: 'root' })
export class GhostApi {
  private readonly http = inject(HttpClient);
  private readonly headers = new HttpHeaders({ 'Accept-Version': 'v6.0' });

  get<T = any>(path: string) {
    return this.run<T>('GET', path);
  }
  post<T = any>(path: string, body?: unknown) {
    return this.run<T>('POST', path, body);
  }
  put<T = any>(path: string, body?: unknown) {
    return this.run<T>('PUT', path, body);
  }
  delete<T = any>(path: string) {
    return this.run<T>('DELETE', path);
  }

  /** Bild hochladen. Antwort: { images: [{ url }] }. */
  upload(file: File, purpose: 'image' | 'profile_image' | 'icon' = 'image') {
    const form = new FormData();
    form.append('file', file);
    form.append('purpose', purpose);
    return this.run<{ images: { url: string; ref?: string }[] }>('POST', '/images/upload/', form);
  }

  /** Datei an einen Upload-Endpunkt senden (z. B. /redirects/upload/). */
  uploadFile<T = any>(path: string, field: string, file: File) {
    const form = new FormData();
    form.append(field, file);
    return this.run<T>('POST', path, form);
  }

  /** Rohdaten holen, etwa den Export. */
  async blob(path: string): Promise<Blob> {
    try {
      return await firstValueFrom(
        this.http.get(BASE + path, {
          headers: this.headers,
          withCredentials: true,
          responseType: 'blob',
        }),
      );
    } catch (e) {
      throw this.toError(e);
    }
  }

  private async run<T>(method: string, path: string, body?: unknown): Promise<T> {
    try {
      const text = await firstValueFrom(
        this.http.request(method, BASE + path, {
          body,
          headers: this.headers,
          withCredentials: true,
          responseType: 'text',
        }),
      );
      return (text && /^[\[{]/.test(text) ? JSON.parse(text) : (text as unknown)) as T;
    } catch (e) {
      throw this.toError(e);
    }
  }

  private toError(e: unknown): ApiError {
    if (e instanceof HttpErrorResponse) {
      let first: any;
      try {
        first = JSON.parse(e.error)?.errors?.[0];
      } catch {
        /* kein JSON */
      }
      return new ApiError(
        first?.context ||
          first?.message ||
          (e.status === 0 ? 'Keine Verbindung zum Server.' : `Fehler ${e.status}`),
        e.status,
        first?.code,
      );
    }
    return e instanceof ApiError ? e : new ApiError(String(e), 0);
  }
}
