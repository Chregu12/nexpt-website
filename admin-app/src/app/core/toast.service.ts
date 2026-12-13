import { Injectable, signal } from '@angular/core';

export interface Toast {
  id: number;
  text: string;
  kind: 'ok' | 'error';
}

@Injectable({ providedIn: 'root' })
export class Toasts {
  readonly items = signal<Toast[]>([]);
  private n = 0;
  ok(text: string) {
    this.push(text, 'ok', 3500);
  }
  error(e: unknown) {
    this.push(e instanceof Error ? e.message : String(e), 'error', 7000);
  }
  private push(text: string, kind: Toast['kind'], ms: number) {
    const id = ++this.n;
    this.items.update((l) => [...l, { id, text, kind }]);
    setTimeout(() => this.items.update((l) => l.filter((t) => t.id !== id)), ms);
  }
}
