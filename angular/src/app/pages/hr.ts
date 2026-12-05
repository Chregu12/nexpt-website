import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageInteractions } from '../interactions/page-interactions';

@Component({
  selector: 'nexpt-hr-page',
  imports: [RouterLink],
  hostDirectives: [PageInteractions],
  templateUrl: './hr.html',
})
export class HrPage {}
