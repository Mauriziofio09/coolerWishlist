import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatAmount } from '../core/format';
import { errorMessage } from '../core/http';
import { Draft, Item, Items } from '../core/items';
import { ItemImage } from './item-image';

/** Adds an item, or edits it if it has an id. Opens as a dialog. */
@Component({
  selector: 'app-item-form',
  imports: [RouterLink, ItemImage],
  template: `
    <dialog #dialog aria-labelledby="form-title" (close)="closed.emit()">
      <form novalidate (submit)="submit($event)">
        <h2 id="form-title">{{ item().id ? 'Edit item' : 'Add item' }}</h2>

        @if (draft().message && !error()) {
          <p class="muted">{{ draft().message }}</p>
        }

        <div class="image">
          <app-item-image [path]="imagePath()" />
          <div>
            <label for="image" class="button secondary">
              {{ uploading() ? 'Uploading…' : imagePath() ? 'Change image' : 'Choose image' }}
            </label>
            <input
              #file
              id="image"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
              aria-describedby="image-error"
              (change)="upload(file)"
            />
            <p id="image-error" class="error" role="status">{{ fields()['image'] }}</p>
          </div>
        </div>
        <input type="hidden" name="imagePath" [value]="imagePath() ?? ''" />
        <input type="hidden" name="inStock" [value]="draft().draft.inStock ?? ''" />

        <label for="title">Title</label>
        <input
          id="title"
          name="title"
          autofocus
          autocomplete="off"
          [value]="item().title ?? ''"
          [attr.aria-invalid]="!!fields()['title']"
          aria-describedby="title-error"
        />
        <p id="title-error" class="error">{{ fields()['title'] }}</p>

        <div class="row">
          <div>
            <label for="price">Price</label>
            <input
              id="price"
              name="price"
              inputmode="decimal"
              autocomplete="off"
              [value]="amount(item().currentPrice)"
              [attr.aria-invalid]="!!fields()['price']"
              aria-describedby="price-error"
            />
          </div>
          <div>
            <label for="currency">Currency</label>
            <select id="currency" name="currency">
              @for (currency of currencies(); track currency) {
                <option [selected]="currency === item().currency">{{ currency }}</option>
              }
            </select>
          </div>
        </div>
        <p id="price-error" class="error">{{ fields()['price'] || fields()['currency'] }}</p>

        <label for="targetPrice">Alert me at <span>(optional)</span></label>
        <input
          id="targetPrice"
          name="targetPrice"
          inputmode="decimal"
          autocomplete="off"
          placeholder="Target price"
          [value]="amount(item().targetPrice)"
          [attr.aria-invalid]="!!fields()['targetPrice']"
          aria-describedby="target-error"
        />
        <p id="target-error" class="error">{{ fields()['targetPrice'] }}</p>

        <label for="url">Link</label>
        <input
          id="url"
          name="url"
          type="url"
          autocomplete="off"
          [value]="item().url ?? ''"
          [attr.aria-invalid]="!!fields()['url']"
          aria-describedby="url-error"
        />
        <p id="url-error" class="error">{{ fields()['url'] }}</p>

        <label for="shop">Shop <span>(optional)</span></label>
        <input
          id="shop"
          name="shop"
          autocomplete="off"
          placeholder="Taken from the link"
          [value]="item().shop ?? ''"
        />

        <label for="note">Note <span>(optional)</span></label>
        <textarea id="note" name="note" rows="3" [value]="item().note ?? ''"></textarea>

        <p class="error" role="alert">
          {{ error() }}
          @if (duplicateId(); as id) {
            <a [routerLink]="['/items', id]" (click)="dialog.close()">Open it</a>
          }
        </p>

        <div class="actions">
          <button type="button" class="secondary" (click)="dialog.close()">Cancel</button>
          <button [disabled]="busy() || uploading()">Save</button>
        </div>
      </form>
    </dialog>
  `,
  styles: `
    form {
      display: grid;
    }

    h2 {
      margin-bottom: 8px;
    }

    label {
      margin: 14px 0 6px;

      span {
        font-weight: 400;
      }
    }

    .image {
      display: grid;
      grid-template-columns: 96px 1fr;
      align-items: center;
      gap: 16px;
      margin-top: 8px;

      label {
        margin: 0;
        font-size: 1rem;
      }

      /* The label is the button. The input stays reachable by keyboard. */
      input {
        position: absolute;
        width: 1px;
        min-height: 0;
        height: 1px;
        padding: 0;
        opacity: 0;
      }

      label:has(+ input:focus-visible) {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
      }
    }

    .row {
      display: grid;
      grid-template-columns: 1fr 110px;
      gap: 12px;

      > div {
        display: grid;
      }
    }

    .error {
      font-size: 0.9rem;

      &:not(:empty) {
        margin-top: 6px;
      }
    }

    .actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-top: 18px;
    }
  `,
})
export class ItemForm {
  private readonly items = inject(Items);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly draft = input.required<Draft>();
  readonly saved = output<Item>();
  readonly closed = output();

  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly fields = linkedSignal(() => this.draft().fields ?? {});
  protected readonly item = computed(() => this.draft().draft);
  protected readonly imagePath = linkedSignal(() => this.item().imagePath);
  protected readonly uploading = signal(false);
  protected readonly duplicateId = signal<number | null>(null);

  protected readonly amount = (cents: number | null | undefined) =>
    cents == null ? '' : formatAmount(cents);
  protected readonly currencies = computed(() => [
    ...new Set(['CHF', 'EUR', this.item().currency ?? 'CHF']),
  ]);

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    const setError = (image: string) => this.fields.update((fields) => ({ ...fields, image }));
    setError('');
    this.uploading.set(true);
    this.items.uploadImage(file).subscribe({
      next: ({ imagePath }) => {
        this.uploading.set(false);
        this.imagePath.set(imagePath);
      },
      error: (error: HttpErrorResponse) => {
        this.uploading.set(false);
        setError(error.status === 413 ? 'The image is larger than 10 MB.' : errorMessage(error));
      },
    });
  }

  protected submit(event: SubmitEvent) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.target as HTMLFormElement));
    this.busy.set(true);
    this.error.set('');
    this.fields.set({});
    this.duplicateId.set(null);
    this.items.save(this.item().id, form).subscribe({
      next: (item) => {
        this.saved.emit(item);
        this.dialog().nativeElement.close();
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(errorMessage(error));
        this.fields.set(error.error?.fields ?? {});
        this.duplicateId.set(error.error?.itemId ?? null);
      },
    });
  }
}
