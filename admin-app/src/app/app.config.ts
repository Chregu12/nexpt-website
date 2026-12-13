import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withFetch()),
    // Hash-Routing: kein Nginx-Fallback nötig, Seitenadressen wie /admin-center/#/posts
    provideRouter(routes, withHashLocation(), withComponentInputBinding()),
  ],
};
