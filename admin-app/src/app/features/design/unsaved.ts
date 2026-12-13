import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { Confirm } from '../../core/confirm.service';

export interface HasUnsaved {
  dirty(): boolean;
}

/** Fragt vor dem Verlassen nach, wenn es ungespeicherte Änderungen gibt. */
export const leaveGuard: CanDeactivateFn<HasUnsaved> = (c) =>
  !c.dirty() ||
  inject(Confirm).ask('Du hast ungespeicherte Änderungen. Seite trotzdem verlassen?', 'Verlassen');
