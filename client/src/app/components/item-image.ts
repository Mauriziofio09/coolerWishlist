import { Component, input } from '@angular/core';

/** The product image, or a neutral placeholder. */
@Component({
  selector: 'app-item-image',
  template: `
    @if (path(); as path) {
      <img [src]="'/api/images/' + path" alt="" loading="lazy" decoding="async" />
    } @else {
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z" />
      </svg>
    }
  `,
  styles: `
    :host {
      display: grid;
      place-items: center;
      overflow: hidden;
      aspect-ratio: 1;
      border-radius: var(--radius);
      background: var(--fill);

      /* Product photos have white backgrounds, also in dark mode. */
      &:has(img) {
        background: light-dark(#fff, #e6e6e6);
      }
    }

    img {
      /* Takes the glare off the white in dark mode. */
      filter: brightness(var(--image-brightness));
      width: 100%;
      height: 100%;
      padding: 8%;
      object-fit: contain;
    }

    svg {
      width: 22%;
      fill: none;
      stroke: var(--line);
      stroke-width: 1.25;
      stroke-linejoin: round;
    }
  `,
})
export class ItemImage {
  readonly path = input.required<string | null | undefined>();
}
