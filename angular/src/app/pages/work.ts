import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageInteractions } from '../interactions/page-interactions';

@Component({
  selector: 'nexpt-work-page',
  imports: [RouterLink],
  hostDirectives: [PageInteractions],
  templateUrl: './work.html',
})
export class WorkPage {}
