import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageInteractions } from '../interactions/page-interactions';

@Component({
  selector: 'nexpt-funktionen-page',
  imports: [RouterLink],
  hostDirectives: [PageInteractions],
  templateUrl: './funktionen.html',
})
export class FunktionenPage {}
