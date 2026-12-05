import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageInteractions } from '../interactions/page-interactions';

@Component({
  selector: 'nexpt-faq-page',
  imports: [RouterLink],
  hostDirectives: [PageInteractions],
  templateUrl: './faq.html',
})
export class FaqPage {}
