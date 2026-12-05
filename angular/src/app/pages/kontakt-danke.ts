import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageInteractions } from '../interactions/page-interactions';

@Component({
  selector: 'nexpt-kontakt-danke-page',
  imports: [RouterLink],
  hostDirectives: [PageInteractions],
  templateUrl: './kontakt-danke.html',
})
export class KontaktDankePage {}
