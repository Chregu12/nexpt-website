import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from '../core/auth.service';
import { Confirm } from '../core/confirm.service';
import { FEATURES } from '../core/features';
import { Toasts } from '../core/toast.service';
import { Icon } from '../shared/icon';

@Component({
  selector: 'nx-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  templateUrl: './shell.html',
})
export class Shell {
  protected readonly auth = inject(Auth);
  protected readonly toasts = inject(Toasts);
  protected readonly confirm = inject(Confirm);
  private readonly router = inject(Router);
  protected readonly navOpen = signal(false);
  protected readonly items = FEATURES.filter((f) => !f.hidden);
  protected readonly siteTitle = computed(() => (this.auth.site()['title'] as string) || 'Nexpt');

  protected link(id: string, path: string) {
    return path ? ['/', id, path] : ['/', id];
  }

  protected async logout() {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }
}
