import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { Icon } from '../components/icon';
import { Auth } from '../core/auth';
import { bookmarklet } from '../core/bookmarklet';
import { errorMessage } from '../core/http';
import { Push } from '../core/notifications';

interface Settings {
  dropThresholdPercent: number;
  pushPublicKey: string | null;
}

@Component({
  selector: 'app-settings',
  imports: [RouterLink, Icon],
  host: { class: 'page narrow' },
  template: `
    <header>
      <a class="back" routerLink="/"><app-icon name="back" />Wishlist</a>
    </header>
    <h1>Settings</h1>

    @if (settings.hasValue()) {
      <section>
        <h2>Notifications on this device</h2>
        @if (!settings.value().pushPublicKey) {
          <p class="muted">
            Not set up on the server yet. The README explains how to add the keys.
          </p>
        } @else if (!push.supported) {
          <p class="muted">
            On an iPhone, notifications only work in the installed app. In Safari, tap Share, then
            “Add to Home Screen”, and open Wishlist from there.
          </p>
        } @else if (pushOn()) {
          <div class="buttons">
            <button [disabled]="busy()" (click)="test()">Send test notification</button>
            <button class="secondary" [disabled]="busy()" (click)="turnOff()">Turn off</button>
          </div>
        } @else {
          <button [disabled]="busy()" (click)="turnOn(settings.value().pushPublicKey!)">
            Enable notifications
          </button>
        }
        <p role="status">{{ pushMessage() }}</p>
      </section>

      <section>
        <h2>Price drops</h2>
        <form novalidate (submit)="save($event, percent.value)">
          <label for="percent">Alert me when a price drops by more than</label>
          <div class="buttons">
            <input
              #percent
              id="percent"
              inputmode="numeric"
              autocomplete="off"
              aria-describedby="unit"
              [value]="settings.value().dropThresholdPercent"
            />
            <span id="unit">%</span>
            <button class="secondary">Save</button>
          </div>
          <p role="status">{{ saveMessage() }}</p>
        </form>
      </section>
    } @else if (settings.error()) {
      <p class="error" role="alert">{{ errorMessage(settings.error()) }}</p>
    } @else {
      <p class="loading">Loading…</p>
    }

    <section>
      <h2>Bookmark button</h2>
      <p class="muted">
        For shops that Wishlist can't read itself, like Galaxus or Zalando. Use it on a product page
        to add the item or update its price.
      </p>
      <p><strong>Mac:</strong> drag this to your bookmarks bar:</p>
      <p>
        <a class="button secondary drag" [href]="bookmarkUrl" (click)="$event.preventDefault()"
          >Add to Wishlist</a
        >
      </p>
      <p>
        <strong>iPhone:</strong> copy the code. In Safari, add any page as a bookmark, then edit the
        bookmark and replace its address with the code.
      </p>
      <button class="secondary" (click)="copyBookmark()">Copy code</button>
      <p role="status">{{ copyMessage() }}</p>
    </section>

    <section>
      <button class="plain danger" (click)="logout()">Log out</button>
      <p class="error" role="alert">{{ logoutError() }}</p>
    </section>
  `,
  styles: `
    section {
      display: grid;
      justify-items: start;
      gap: var(--space-3);
      margin-top: var(--space-5);
      padding-top: var(--space-5);
      border-top: 1px solid var(--hairline);

      > p:empty {
        display: none;
      }
    }

    form {
      display: grid;
      gap: var(--space-2);
    }

    .buttons {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
    }

    .drag {
      border: 2px dashed var(--line);
      cursor: grab;
    }

    #percent {
      width: 88px;
      min-height: 60px;
      font: 800 2.25rem / 1 var(--font-display);
      text-align: center;
    }
  `,
})
export class SettingsPage {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly push = inject(Push);
  protected readonly errorMessage = errorMessage;

  protected readonly settings = httpResource<Settings>(() => '/api/settings');
  protected readonly pushOn = signal(false);
  protected readonly busy = signal(false);
  protected readonly pushMessage = signal('');
  protected readonly saveMessage = signal('');
  protected readonly logoutError = signal('');
  protected readonly copyMessage = signal('');

  private readonly bookmarkCode = bookmarklet(location.origin);
  // Angular blocks javascript: links. This one contains nothing but our own code.
  protected readonly bookmarkUrl = inject(DomSanitizer).bypassSecurityTrustUrl(this.bookmarkCode);

  constructor() {
    if (this.push.supported) this.run(async () => this.pushOn.set(await this.push.isOn()));
  }

  /** Runs a push action and shows what went wrong, if anything. */
  private async run(action: () => Promise<void>) {
    this.busy.set(true);
    this.pushMessage.set('');
    try {
      await action();
    } catch (error) {
      this.pushMessage.set(
        error instanceof HttpErrorResponse
          ? errorMessage(error)
          : `This browser couldn't do that: ${(error as Error).message}`,
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected turnOn(publicKey: string) {
    return this.run(async () => {
      const allowed = await this.push.turnOn(publicKey);
      this.pushOn.set(allowed);
      if (!allowed) {
        this.pushMessage.set('Notifications are blocked. Allow them in the system settings first.');
      }
    });
  }

  protected turnOff() {
    return this.run(async () => {
      await this.push.turnOff();
      this.pushOn.set(false);
    });
  }

  protected test() {
    return this.run(async () => {
      const { devices } = await this.push.test();
      this.pushMessage.set(`Sent to ${devices} ${devices === 1 ? 'device' : 'devices'}.`);
    });
  }

  protected save(event: Event, dropThresholdPercent: string) {
    event.preventDefault();
    this.saveMessage.set('');
    this.http.put('/api/settings', { dropThresholdPercent }).subscribe({
      next: () => this.saveMessage.set('Saved.'),
      error: (error) => this.saveMessage.set(errorMessage(error)),
    });
  }

  protected copyBookmark() {
    navigator.clipboard.writeText(this.bookmarkCode).then(
      () => this.copyMessage.set('Copied.'),
      () => this.copyMessage.set("Copying isn't allowed in this browser."),
    );
  }

  protected logout() {
    this.auth.logout().subscribe({
      next: () => this.router.navigateByUrl('/login'),
      error: (error) => this.logoutError.set(errorMessage(error)),
    });
  }
}
