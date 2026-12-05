import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageInteractions } from '../interactions/page-interactions';
import { Contact } from '../shared/contact';
@Component({
  selector: 'nexpt-kontakt-page',
  imports: [RouterLink, Contact],
  hostDirectives: [PageInteractions],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './kontakt.html',
})
export class KontaktPage {}
