import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import playbook from '../content/playbook.json';
import { GuideCover } from '../shared/guide-cover';
import { DiagramPlayer } from '../shared/diagram-player';
import { PlaybookGallery } from '../shared/playbook-gallery';

@Component({
  imports: [RouterLink, GuideCover, DiagramPlayer, PlaybookGallery],
  templateUrl: './arbeitsweise.html',
  styleUrls: ['./arbeitsweise.css', './arbeitsweise-architektur.css'],
})
export class ArbeitsweisePage {
  protected readonly book = playbook;
}
