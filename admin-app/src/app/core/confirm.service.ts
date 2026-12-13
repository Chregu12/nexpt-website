import { Injectable, signal } from '@angular/core';

export interface ConfirmRequest {
  text: string;
  okLabel: string;
  danger: boolean;
  resolve: (v: boolean) => void;
}

/** Bestätigungsdialog. Die Shell zeigt die offene Anfrage an. Aufruf: `if (await confirm.ask('…')) …` */
@Injectable({ providedIn: 'root' })
export class Confirm {
  readonly request = signal<ConfirmRequest | null>(null);
  ask(text: string, okLabel = 'Löschen', danger = true) {
    return new Promise<boolean>((resolve) => this.request.set({ text, okLabel, danger, resolve }));
  }
  answer(v: boolean) {
    this.request()?.resolve(v);
    this.request.set(null);
  }
}
