import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatAmount } from '../core/format';
import { errorMessage } from '../core/http';
import { Item, Items } from '../core/items';

/** Adds an item, or edits it if it has an id. Opens as a dialog. */
@Component({
  selector: 'app-item-form',
  imports: [RouterLink],
  template: `
    <dialog #dialog aria-labelledby="form-title" (close)="closed.emit()">
      <form novalidate (submit)="submit($event)">
        <h2 id="form-title">{{ item().id ? 'Edit item' : 'Add item' }}</h2>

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
              [value]="price()"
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
          <button [disabled]="busy()">Save</button>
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

  readonly item = input.required<Partial<Item>>();
  readonly saved = output<Item>();
  readonly closed = output();

  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly fields = signal<Record<string, string>>({});
  protected readonly duplicateId = signal<number | null>(null);

  protected readonly price = computed(() => {
    const cents = this.item().currentPrice;
    return cents == null ? '' : formatAmount(cents);
  });
  protected readonly currencies = computed(() => [
    ...new Set(['CHF', 'EUR', this.item().currency ?? 'CHF']),
  ]);

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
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
