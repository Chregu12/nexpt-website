import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'nx-not-found',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `<h1>Seite nicht gefunden</h1>
    <p><a routerLink="/dashboard">Zum Dashboard</a></p>`,
})
export class NotFound {}
