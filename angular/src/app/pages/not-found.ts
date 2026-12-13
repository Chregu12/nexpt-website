import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  imports: [RouterLink],
  template:
    '<main id="main" class="subpage"><h1>Seite nicht gefunden</h1><p>Diese Adresse gibt es bei Nexpt nicht.</p><a class="text-link" routerLink="/work">Zu Nexpt Work</a></main>',
})
export class NotFoundPage {}
