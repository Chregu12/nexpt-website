import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageInteractions } from '../interactions/page-interactions';

@Component({
  selector: 'nexpt-einsatzbereiche-page',
  imports: [RouterLink],
  hostDirectives: [PageInteractions],
  templateUrl: './einsatzbereiche.html',
})
export class EinsatzbereichePage {}
