import {
  afterNextRender,
  ApplicationRef,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
} from '@angular/core';

@Directive({ selector: 'form[nexptContact]', standalone: true })
export class Contact {
  constructor() {
    const form = inject<ElementRef<HTMLFormElement>>(ElementRef).nativeElement;
    const app = inject(ApplicationRef);
    const destroy = inject(DestroyRef);

    afterNextRender(() => {
      void app.whenStable().then(() => {
        if (destroy.destroyed) return;

        const controller = new AbortController();
        destroy.onDestroy(() => controller.abort());
        connectContactForm(form, controller.signal);
      });
    });
  }
}

function connectContactForm(form: HTMLFormElement, signal: AbortSignal) {
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const availability = form.querySelector<HTMLElement>('#contact-availability')!;
  const feedback = form.querySelector<HTMLElement>('#contact-feedback')!;
  const message = form.querySelector<HTMLTextAreaElement>('[name="message"]')!;
  const counter = form.querySelector<HTMLElement>('#contact-counter')!;
  const captcha = form.querySelector<HTMLElement>('#contact-captcha')!;
  const widget = form.querySelector<HTMLElement & { reset?: () => void }>('altcha-widget')!;
  const idleLabel = [...button.childNodes];
  let ready = false;
  let busy = false;
  let native = false;

  const count = () => {
    counter.textContent = String(message.value.length);
  };
  message.addEventListener('input', count, { signal });
  count();

  form.addEventListener(
    'submit',
    async (event) => {
      if (!ready || busy || !form.reportValidity()) {
        event.preventDefault();
        return;
      }

      if (native) {
        const subject = form.querySelector<HTMLSelectElement>('[name="subject"]')!;
        form.querySelector<HTMLInputElement>('[name="_subject"]')!.value =
          `Nexpt Kontakt: ${subject.value}`;
        busy = true;
        button.disabled = true;
        button.textContent = 'Weiter zur Prüfung …';
        return;
      }

      event.preventDefault();
      const values = new FormData(form);
      const altcha = values.get('altcha');
      if (!altcha) {
        feedback.textContent = 'Bitte bestätige den Spam-Schutz.';
        feedback.dataset['state'] = 'error';
        feedback.focus();
        return;
      }

      busy = true;
      button.disabled = true;
      button.textContent = 'Wird gesendet …';
      feedback.textContent = 'Deine Nachricht wird übermittelt …';
      feedback.dataset['state'] = 'pending';

      try {
        const response = await fetch('/api/contact/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: values.get('name'),
            email: values.get('email'),
            company: values.get('company'),
            subject: values.get('subject'),
            message: values.get('message'),
            website: values.get('website'),
            consent: values.get('consent') === 'on',
            altcha,
          }),
          signal,
        });
        const result = await response.json();
        if (signal.aborted) return;
        if (!response.ok)
          throw new Error(result.error || 'Der Versand konnte nicht bestätigt werden.');

        feedback.textContent = result.message;
        feedback.dataset['state'] = 'success';
        form.reset();
        count();
      } catch (error) {
        if (signal.aborted) return;
        const reason =
          error instanceof Error && error.message
            ? error.message
            : 'Der Versand konnte nicht bestätigt werden.';
        feedback.textContent = reason + ' Deine Eingaben bleiben erhalten.';
        feedback.dataset['state'] = 'error';
      } finally {
        if (!signal.aborted) {
          widget.reset?.();
          busy = false;
          button.disabled = !ready;
          button.replaceChildren(...idleLabel);
          feedback.focus();
        }
      }
    },
    { signal },
  );

  void loadAvailability();

  async function loadAvailability() {
    try {
      const response = await fetch('/api/contact/status', { signal });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (signal.aborted) return;

      ready = result.ready === true;
      native = result.provider === 'formsubmit';
      if (native) {
        captcha.hidden = true;
        // ALTCHA's checkbox still participates in form validation when hidden.
        widget.remove();
        if (ready && /^https:\/\/formsubmit\.co\/[A-Za-z0-9_-]+$/.test(result.action || '')) {
          form.action = result.action;
        }
      }
      availability.textContent = ready
        ? ''
        : 'Das Kontaktformular wird gerade eingerichtet. Bitte versuche es später erneut.';
      button.disabled = !ready;
    } catch {
      if (signal.aborted) return;
      availability.textContent =
        'Das Kontaktformular ist gerade nicht erreichbar. Bitte versuche es später erneut.';
    }
  }

  const widgetUrl = new URL('assets/altcha.min.js', form.ownerDocument.baseURI).href;
  void import(/* @vite-ignore */ widgetUrl).catch(() => {});
}
