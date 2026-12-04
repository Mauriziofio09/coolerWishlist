import { Component, input, linkedSignal } from '@angular/core';

interface Placement {
  /** "cutout" = on a plain light background, which then disappears. "photo" = everything else. */
  kind: 'cutout' | 'photo';
  /** In percent of the square frame. */
  width: number;
  left: number;
  top: number;
  /** Lifts an off-white background to pure white. */
  brightness: number;
}

const SIZE = 128;

/** Finds the product in the picture, so it can stand on the shelf without its white margins. */
function place(image: HTMLImageElement): Placement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.fillStyle = '#fff'; // behind transparent pictures
  context.fillRect(0, 0, SIZE, SIZE);
  context.drawImage(image, 0, 0, SIZE, SIZE);
  const { data } = context.getImageData(0, 0, SIZE, SIZE);
  const pixel = (x: number, y: number) => {
    const i = (y * SIZE + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };

  const end = SIZE - 1;
  const corners = [pixel(0, 0), pixel(end, 0), pixel(0, end), pixel(end, end)];
  const darkest = Math.min(...corners.flat());
  let [x0, y0, x1, y1] = [0, 0, SIZE, SIZE];
  const cutout = darkest > 225 && Math.max(...corners.flat()) - darkest < 12;
  if (cutout) {
    const background = corners[0];
    const columns: number[] = [];
    const rows: number[] = [];
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (pixel(x, y).some((value, i) => Math.abs(value - background[i]) > 5)) {
          columns.push(x);
          rows.push(y);
        }
      }
    }
    if (columns.length) {
      // A little air, because the edges of white products are hard to see.
      [x0, x1] = [Math.min(...columns) - 2, Math.max(...columns) + 3];
      [y0, y1] = [Math.min(...rows) - 2, Math.max(...rows) + 1];
    }
  }

  // The product fills the frame, centered and standing on its lower edge.
  const ratio = image.naturalHeight / image.naturalWidth;
  const width = (SIZE / Math.max(x1 - x0, (y1 - y0) * ratio)) * 100;
  const height = width * ratio;
  return {
    kind: cutout ? 'cutout' : 'photo',
    width,
    left: 50 - ((x0 + x1) / 2 / SIZE) * width,
    top: 100 - (y1 / SIZE) * height,
    brightness: cutout ? 255 / darkest : 1,
  };
}

/** The product, standing on the lower edge. A parcel stands in if there's no picture. */
@Component({
  selector: 'app-item-image',
  template: `
    @if (path(); as path) {
      <img
        #image
        [src]="'/api/images/' + path"
        alt=""
        decoding="async"
        [class]="placement()?.kind ?? 'waiting'"
        [style.width.%]="placement()?.width"
        [style.left.%]="placement()?.left"
        [style.top.%]="placement()?.top"
        [style.--lift]="placement()?.brightness"
        (load)="placement.set(place(image))"
      />
    } @else {
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <path class="front" d="M14 42h72v58H14z" />
        <path class="lid" d="M22 28h56l8 14H14z" />
        <path class="tape" d="M44 28h12l2 14v16H42V42z" />
      </svg>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      overflow: hidden;
      width: 100%;
      aspect-ratio: 1;
    }

    /* Where the product touches the shelf. */
    :host::before {
      content: '';
      position: absolute;
      inset: auto 8% -3%;
      height: 7%;
      border-radius: 50%;
      background: radial-gradient(closest-side, rgb(16 27 45 / 45%), transparent);
    }

    img {
      position: absolute;
      max-width: none;
      pointer-events: none;
    }

    .waiting {
      width: 100%;
      opacity: 0;
    }

    .cutout {
      filter: brightness(var(--lift));
      mix-blend-mode: multiply;
    }

    .photo {
      outline: 3px solid #fff;
      outline-offset: -3px;
    }

    svg {
      position: absolute;
      inset: auto 18% 0;
      width: 64%;
    }

    .front {
      fill: #a9b4bf;
    }

    .lid {
      fill: #c0c9d2;
    }

    .tape {
      fill: #8d9aa8;
    }

    @media (prefers-reduced-motion: no-preference) {
      .cutout,
      .photo {
        animation: settle var(--slow) var(--ease);
      }
    }

    @keyframes settle {
      from {
        opacity: 0;
        translate: 0 -10px;
      }
    }
  `,
})
export class ItemImage {
  readonly path = input.required<string | null | undefined>();
  protected readonly place = place;
  /** Measured once the picture has loaded, and again for every new one. */
  protected readonly placement = linkedSignal<string | null | undefined, Placement | null>({
    source: this.path,
    computation: () => null,
  });
}
