import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageInteractions } from '../interactions/page-interactions';

@Component({
  selector: 'nexpt-outline-page',
  imports: [RouterLink],
  hostDirectives: [PageInteractions],
  templateUrl: './outline.html',
})
export class OutlinePage {}
