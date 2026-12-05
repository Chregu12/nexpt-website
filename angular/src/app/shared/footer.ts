import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
@Component({ selector: 'nexpt-footer', imports: [RouterLink], templateUrl: './footer.html' })
export class Footer {
  readonly hideContact = input(false);
}
