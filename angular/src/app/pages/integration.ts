import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageInteractions } from '../interactions/page-interactions';

@Component({
  selector: 'nexpt-integration-page',
  imports: [RouterLink],
  hostDirectives: [PageInteractions],
  templateUrl: './integration.html',
})
export class IntegrationPage {}
