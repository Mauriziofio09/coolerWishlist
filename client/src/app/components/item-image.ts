import { Component } from '@angular/core';

/** A neutral placeholder until products have images. */
@Component({
  selector: 'app-item-image',
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z" />
    </svg>
  `,
  styles: `
    :host {
      display: grid;
      place-items: center;
      aspect-ratio: 1;
      border-radius: var(--radius);
      background: var(--fill);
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
export class ItemImage {}
