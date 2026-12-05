import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageInteractions } from '../interactions/page-interactions';

@Component({
  selector: 'nexpt-wer-wir-sind-page',
  imports: [RouterLink],
  hostDirectives: [PageInteractions],
  templateUrl: './wer-wir-sind.html',
})
export class WerWirSindPage {}
