import {
  afterNextRender,
  ApplicationRef,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  NgZone,
} from '@angular/core';
import { parallax } from './parallax.js';
import { pencil } from './pencil.js';
import { productMotion } from './product-motion.js';
import { workStories } from './work-stories.js';
import { workflowShowcase } from './workflow-showcase.js';

@Directive({ standalone: true })
export class PageInteractions {
  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const app = inject(ApplicationRef);
    const destroy = inject(DestroyRef);
    const zone = inject(NgZone);

    afterNextRender(() => {
      // The story controls move between panels after Angular's hydration cleanup.
      void app.whenStable().then(() => {
        if (destroy.destroyed) return;

        zone.runOutsideAngular(() => {
          const scope = new InteractionScope();
          destroy.onDestroy(() => scope.destroy());
          const motion = productMotion(host, scope);
          pencil(host, scope);
          parallax(host, scope);
          workflowShowcase(host, scope);
          workStories(host, scope, motion);
        });
      });
    });
  }
}

class InteractionScope {
  private readonly controller = new AbortController();
  private readonly frames = new Set<number>();
  private readonly animations = new Set<Animation>();
  private readonly cleanup: VoidFunction[] = [];

  on(
    target: EventTarget | null,
    type: string,
    listener: EventListener,
    options?: AddEventListenerOptions,
  ) {
    target?.addEventListener(type, listener, { ...options, signal: this.controller.signal });
  }

  frame(callback: FrameRequestCallback) {
    const id = requestAnimationFrame((time) => {
      this.frames.delete(id);
      callback(time);
    });
    this.frames.add(id);
    return id;
  }

  cancelFrame(id: number) {
    if (this.frames.delete(id)) cancelAnimationFrame(id);
  }

  animate(element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
    const animation = element.animate(frames, options);
    this.animations.add(animation);
    const forget = () => this.animations.delete(animation);
    void animation.finished.then(forget, forget);
    return animation;
  }

  intersection(callback: IntersectionObserverCallback, options: IntersectionObserverInit) {
    const observer = new IntersectionObserver((entries, current) => {
      if (!this.controller.signal.aborted) callback(entries, current);
    }, options);
    this.onDestroy(() => observer.disconnect());
    return observer;
  }

  resize(callback: ResizeObserverCallback) {
    const observer = new ResizeObserver((entries, current) => {
      if (!this.controller.signal.aborted) callback(entries, current);
    });
    this.onDestroy(() => observer.disconnect());
    return observer;
  }

  onDestroy(cleanup: VoidFunction) {
    this.cleanup.push(cleanup);
  }

  destroy() {
    this.controller.abort();
    this.frames.forEach((id) => cancelAnimationFrame(id));
    this.frames.clear();
    this.animations.forEach((animation) => animation.cancel());
    this.animations.clear();
    this.cleanup.forEach((cleanup) => cleanup());
  }
}
