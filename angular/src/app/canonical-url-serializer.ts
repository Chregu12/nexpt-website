import { DefaultUrlSerializer, UrlTree } from '@angular/router';

export class CanonicalUrlSerializer extends DefaultUrlSerializer {
  override parse(url: string): UrlTree {
    return super.parse(url.replace(/^(\/(?:work(?:\/[^?#]*?)?|home))\/+(?=[?#]|$)/, '$1'));
  }
  override serialize(tree: UrlTree): string {
    return super
      .serialize(tree)
      .replace(/^(\/work(?:\/[^?#]*?)?)(?=[?#]|$)/, (_, path) => path.replace(/\/+$/, '') + '/');
  }
}
