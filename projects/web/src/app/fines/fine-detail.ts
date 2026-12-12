import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Comment, Fine, FinesService, Gif, rands } from '../core/fines.service';
import { TeamService } from '../core/team.service';
import { MediaService } from '../core/media.service';
import { ShareService } from '../core/share.service';
import { SupabaseService } from '../core/supabase.service';
import { SoundService } from '../core/sound.service';
import { shareLabelFor } from '../core/phone';
import { Loader } from '../core/loader/loader';

/** One fine, and the button that makes it count. */
@Component({
  selector: 'app-fine-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, Loader],
  template: `
    <main class="screen">
      @if (proofFailed()) {
        <p class="note" role="alert">
          The fine was issued, but the proof did not upload. Try attaching it again below.
        </p>
      }
      <a class="back" routerLink="/home">&larr; Feed</a>

      @if (loading()) {
        <app-loader />
      } @else if (!fine()) {
        <h1>Not found</h1>
        <p class="quiet">That fine isn't on your team, or it never existed.</p>
      } @else {
        <header>
          <p class="eyebrow" [class.flash]="justSeconded()">{{ label(fine()!.state) }}</p>
          <h1>{{ fine()!.fine_type?.name }}</h1>
          <p class="amount">
            {{ money(fine()!.amount_cents) }}
            @if (fine()!.fine_offender.length > 1) {
              <span class="split">{{ fine()!.split === 'each' ? 'each' : 'split between them' }}</span>
            }
          </p>
        </header>

        <p class="reason">{{ fine()!.reason }}</p>

        <!-- EV-4/EV-5: seconders and voters see the proof before they act. -->
        @if (proofUrl()) {
          <figure class="proof">
            @if (fine()!.proof_kind === 'video') {
              <video [src]="proofUrl()!" controls muted playsinline></video>
            } @else {
              <img [src]="proofUrl()!" alt="Proof attached to this fine" />
            }
            <figcaption>
              Proof &middot; team only
              @if (canRemoveProof()) {
                <button type="button" (click)="dropProof()" [disabled]="busy()">Remove</button>
              }
            </figcaption>
          </figure>
        }

        @if (fine()!.state === 'valid' || fine()!.state === 'paid') {
          <button class="ghost" type="button" (click)="shareFine()">{{ shareLabel() }}</button>
        }

        <dl class="facts">
          <dt>Issued by</dt>
          <dd>{{ fine()!.issuer?.display_name }}</dd>
          <dt>Seconds</dt>
          <dd>{{ fine()!.fine_second.length }} of 2</dd>
          @if (fine()!.state === 'proposed') {
            <dt>Window</dt>
            <dd>{{ remaining(fine()!.expires_at) }}</dd>
          }
        </dl>

        <section>
          <h2>Who's paying</h2>
          <ul class="people">
            @for (o of fine()!.fine_offender; track o.member?.id) {
              <li>
                <span>{{ o.member?.display_name }}</span>
                <span class="share">{{ money(o.share_cents) }}</span>
              </li>
            }
          </ul>
        </section>

        @if (canSecond()) {
          <button type="button" (click)="second()" [disabled]="busy()">
            {{ busy() ? 'Seconding...' : 'Second this fine' }}
          </button>
          <p class="hint">
            Two seconds make it valid. The issuer and anyone being fined can't second it.
          </p>
        } @else {
          <p class="hint">{{ whyNot() }}</p>
        }
      }

      @if (canDispute()) {
        @if (!disputing()) {
          <button class="ghost" type="button" (click)="disputing.set(true)">Dispute this</button>
        } @else {
          <form class="dispute" (ngSubmit)="dispute()">
            <label for="why">Why is it unfair?</label>
            <textarea id="why" name="why" rows="3" [(ngModel)]="why" [disabled]="busy()"></textarea>
            <p class="hint">
              It goes to a team vote for 48 hours. The issuer, anyone fined and the seconders
              can't vote. A tie, or fewer than three votes, goes your way.
            </p>
            <div class="pair">
              <button type="submit" [disabled]="busy() || !why.trim()">Send it to a vote</button>
              <button class="ghost" type="button" (click)="disputing.set(false)" [disabled]="busy()">
                Cancel
              </button>
            </div>
          </form>
        }
      }

      <!-- CG-1: a comment thread beneath every fine; anyone may post. -->
      <section class="thread">
        <h2>{{ comments().length }} {{ comments().length === 1 ? 'comment' : 'comments' }}</h2>

        @for (c of comments(); track c.id) {
          <div class="comment">
            <div class="said">
              <p class="author">{{ c.member?.display_name }}</p>
              @if (c.body) { <p class="text">{{ c.body }}</p> }
              @if (c.gif_url) {
                <img class="gif" [src]="c.gif_url" [alt]="'GIF from ' + c.member?.display_name" loading="lazy" />
              }
            </div>
            @if (canDelete(c)) {
              <button class="del" type="button" (click)="removeComment(c)" [disabled]="busy()"
                      [attr.aria-label]="'Delete comment by ' + c.member?.display_name">&times;</button>
            }
          </div>
        }

        <form class="say" (ngSubmit)="comment()">
          @if (pickedGif(); as g) {
            <div class="chosen">
              <img [src]="g.preview" alt="" />
              <button type="button" (click)="pickedGif.set(null)" aria-label="Remove GIF">&times;</button>
            </div>
          }
          <div class="sayrow">
            <input name="say" placeholder="Say something" [(ngModel)]="draft" [disabled]="busy()" />
            @if (giphyOn()) {
              <button class="gifbtn" type="button" (click)="togglePicker()" [disabled]="busy()">GIF</button>
            }
            <button type="submit" [disabled]="busy() || (!draft.trim() && !pickedGif())">Post</button>
          </div>
        </form>

        @if (picking()) {
          <div class="picker">
            <input name="gq" placeholder="Search Giphy" [(ngModel)]="gifQuery"
                   (keyup.enter)="searchGifs()" [disabled]="searching()" />
            <button type="button" (click)="searchGifs()" [disabled]="searching()">
              {{ searching() ? '...' : 'Search' }}
            </button>
            <div class="results">
              @for (g of gifs(); track g.id) {
                <button type="button" (click)="choose(g)">
                  <img [src]="g.preview" [alt]="g.title" loading="lazy" />
                </button>
              }
              @if (!searching() && gifs().length === 0) {
                <p class="hint">Nothing yet. Search for something.</p>
              }
            </div>
            <p class="hint">Powered by Giphy. The team's rating setting applies.</p>
          </div>
        }
      </section>

      <!-- An admin can take a fine off the board. Voided, not deleted: the
           seconds and comments other people made around it stay true. -->
      @if (isAdmin() && fine()) {
        <section class="admin">
          @if (fine()!.state === 'withdrawn') {
            <p class="hint">This fine is void. It counts for nothing and is off the tab.</p>
            <button class="ghost" type="button" (click)="restore()" [disabled]="busy()">
              Put it back
            </button>
          } @else if (fine()!.state !== 'paid') {
            @if (!voiding()) {
              <button class="ghost" type="button" (click)="voiding.set(true)">Void this fine</button>
            } @else {
              <label for="vr">Why are you voiding it?</label>
              <input id="vr" name="vr" [(ngModel)]="voidReason" [disabled]="busy()"
                     placeholder="The team will see this" />
              <div class="pair">
                <button type="submit" (click)="doVoid()" [disabled]="busy() || !voidReason.trim()">
                  Void it
                </button>
                <button class="ghost" type="button" (click)="voiding.set(false)">Cancel</button>
              </div>
              <p class="hint">
                It stops counting straight away and drops off the tab. You can put it back.
              </p>
            }
          }
        </section>
      }

      @if (error()) {
        <p class="note" role="alert">{{ error() }}</p>
      }
    </main>
  `,
  styles: `

    .back { color: var(--mut); text-decoration: none; font-size: 15px; }
    .back:hover { color: var(--ink); }
    .eyebrow { margin: 0; font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    h1 { margin: 2px 0 0; font: 700 var(--h-screen)/1.05 var(--font-display); letter-spacing: -0.01em; }
    .amount { margin: 6px 0 0; font-size: 20px; font-weight: 600;
      font-variant-numeric: tabular-nums; }
    .split { margin-left: 8px; font-size: 14px; font-weight: 500; color: var(--mut); }
    /* The reason is what the fine is about. The type and amount name it, but
       this is the sentence people read, so it carries the weight. */
    .reason { margin: 0; padding: 16px 18px; border-left: 4px solid var(--acc);
      font: 600 clamp(19px, 5.6vw, 26px)/1.35 var(--font-body);
      letter-spacing: -0.01em; text-wrap: pretty; }
    .facts { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 6px 16px;
      align-items: baseline; }
    dt { font: 600 12px/1.4 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    dd { margin: 0; font-size: 16px; }
    h2 { margin: 0 0 8px; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .people { list-style: none; margin: 0; padding: 0; display: flex;
      flex-direction: column; gap: 2px; }
    .people li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px;
      padding: 12px 14px; border: 1px solid var(--line); font-size: 16px; }
    .share { font-variant-numeric: tabular-nums; color: var(--mut); }
    button { padding: 16px; border: none; cursor: pointer; background: var(--acc);
      color: var(--on); font: 700 16px/1 var(--font-display);
      letter-spacing: 0.08em; text-transform: uppercase; }
    button:disabled { opacity: 0.5; cursor: default; }
    .quiet { margin: 0; color: var(--mut); font-size: 15px; }
    .proof { margin: 0; border: 1.5px solid var(--line); }
    .proof img, .proof video { display: block; width: 100%; height: auto; max-height: 60vh;
      object-fit: contain; background: #000; }
    .proof figcaption { display: flex; align-items: center; justify-content: space-between;
      gap: 8px; padding: 8px 10px; font: 600 11px var(--font-display);
      letter-spacing: 0.08em; text-transform: uppercase; color: var(--mut); }
    .proof figcaption button { min-height: 32px; padding: 0 10px; cursor: pointer; background: none;
      border: 1px solid var(--line); color: var(--ink); font: 600 11px var(--font-display); }
    .admin { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px;
      border: 1.5px solid var(--hot); }
    .admin label { font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .admin input { min-height: 48px; padding: 0 12px; background: none; color: var(--ink);
      border: 1.5px solid var(--line); font: 400 16px var(--font-body); }
    .admin .pair button[type='submit'] { background: var(--hot); color: var(--bg); border: 0;
      min-height: 48px; cursor: pointer; font: 600 15px var(--font-display); }
    .thread { display: flex; flex-direction: column; gap: 8px; }
    .thread h2 { margin: 0; font: 600 12px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    .comment { display: flex; gap: 8px; align-items: flex-start;
      padding: 10px 12px; border: 1px solid var(--line); }
    .said { flex: 1; min-width: 0; }
    .author { margin: 0; font: 600 13px var(--font-display); letter-spacing: 0.06em;
      text-transform: uppercase; color: var(--mut); }
    .text { margin: 2px 0 0; font-size: 15px; }
    .gif { margin-top: 6px; max-width: 100%; height: auto; display: block; }
    .del { flex: none; min-width: 32px; min-height: 32px; cursor: pointer; background: none;
      border: 1px solid var(--line); color: var(--mut); font-size: 18px; line-height: 1; }
    .say { display: flex; flex-direction: column; gap: 6px; }
    .sayrow { display: flex; gap: 6px; }
    .sayrow input { flex: 1; min-width: 0; min-height: 48px; padding: 0 12px; background: none;
      color: var(--ink); border: 1.5px solid var(--line); font: 400 16px var(--font-body); }
    .sayrow button { flex: none; min-height: 48px; padding: 0 16px; cursor: pointer; border: 0;
      background: var(--acc); color: var(--on); font: 600 15px var(--font-display); }
    .gifbtn { background: none !important; border: 1.5px solid var(--line) !important;
      color: var(--ink) !important; }
    .chosen { position: relative; align-self: flex-start; }
    .chosen img { max-width: 160px; display: block; }
    .chosen button { position: absolute; top: 0; right: 0; min-width: 32px; min-height: 32px;
      cursor: pointer; background: var(--bg); border: 1px solid var(--line); color: var(--ink); }
    .picker { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px;
      border: 1.5px solid var(--line); }
    .picker > input { flex: 1; min-width: 0; min-height: 44px; padding: 0 10px; background: none;
      color: var(--ink); border: 1.5px solid var(--line); font: 400 15px var(--font-body); }
    .picker > button { min-height: 44px; padding: 0 14px; cursor: pointer; border: 0;
      background: var(--acc); color: var(--on); font: 600 14px var(--font-display); }
    .results { flex: 1 0 100%; display: grid; gap: 4px; max-height: 260px; overflow-y: auto;
      grid-template-columns: repeat(auto-fill, minmax(90px, 1fr)); }
    .results button { padding: 0; cursor: pointer; background: none; border: 1px solid var(--line); }
    .results img { width: 100%; height: 90px; object-fit: cover; display: block; }
    .dispute { display: flex; flex-direction: column; gap: 8px; }
    .dispute label { font: 600 13px/1.2 var(--font-display); letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--mut); }
    textarea { padding: 12px; background: none; color: var(--ink);
      border: 1.5px solid var(--line); font: 400 16px var(--font-body); resize: vertical; }
    .pair { display: flex; gap: 8px; flex-wrap: wrap; }
    .pair button { flex: 1 1 12ch; }
    .ghost { min-height: 48px; padding: 0 18px; cursor: pointer; background: none;
      border: 1.5px solid var(--line); color: var(--ink);
      font: 600 15px var(--font-display); }
    .hint { margin: 0; font-size: 14px; color: var(--mut); line-height: 1.5; }
    .flash { animation: pop 420ms ease-out; color: var(--acc); }
    .note { animation: shake 240ms ease-in-out; margin: 0; padding: 12px 14px; border-left: 3px solid var(--hot);
      font-size: 15px; line-height: 1.5; }
  `,
})
export class FineDetail implements OnInit {
  private readonly fines = inject(FinesService);
  private readonly supabase = inject(SupabaseService);
  private readonly sound = inject(SoundService);
  private readonly teams = inject(TeamService);
  private readonly media = inject(MediaService);
  private readonly sharer = inject(ShareService);

  /** Bound from the route by withComponentInputBinding. */
  readonly id = input.required<string>();

  readonly fine = signal<Fine | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly justSeconded = signal(false);
  readonly disputing = signal(false);
  why = '';
  readonly comments = signal<Comment[]>([]);
  readonly giphyOn = signal(false);
  readonly picking = signal(false);
  readonly searching = signal(false);
  readonly gifs = signal<Gif[]>([]);
  readonly pickedGif = signal<Gif | null>(null);
  readonly proofUrl = signal<string | null>(null);
  readonly shareLabel = signal('Share this one');
  readonly voiding = signal(false);
  voidReason = '';
  private readonly isAdmin = signal(false);
  draft = '';
  gifQuery = '';
  private readonly myId = signal<string | null>(null);

  readonly money = rands;

  /**
   * Not the constructor: route inputs are bound after construction, so reading
   * a required input there throws NG0950 -- which it did on every single fine,
   * because issuing one navigates straight here.
   */
  protected readonly proofFailed = signal(false);

  ngOnInit(): void {
    const nav: unknown = history.state;
    this.proofFailed.set(
      typeof nav === 'object' && nav !== null && 'proofFailed' in nav && nav.proofFailed === true,
    );
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [me, f, comments, team] = await Promise.all([
        this.supabase.currentMember(),
        this.fines.fine(this.id()),
        this.fines.comments(this.id()),
        this.teams.team(),
      ]);
      this.myId.set(me?.id ?? null);
      this.isAdmin.set(me?.role === 'admin');
      this.fine.set(f);
      this.comments.set(comments);
      // CG-5: the picker appears only when Giphy is configured.
      this.giphyOn.set(team?.giphy_enabled ?? false);
      this.proofUrl.set(await this.media.url('proof', f?.proof_ref ?? null));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not load the fine.');
    } finally {
      this.loading.set(false);
    }
  }

  /** Mirrors check_second, so the button is not offered where it would be refused. */
  canSecond(): boolean {
    const f = this.fine();
    const me = this.myId();
    if (!f || !me) return false;
    if (f.state !== 'proposed' && f.state !== 'valid') return false;
    if (f.issuer?.id === me) return false;
    if (f.fine_offender.some((o) => o.member?.id === me)) return false;
    return !f.fine_second.some((s) => s.member_id === me);
  }

  whyNot(): string {
    const f = this.fine();
    const me = this.myId();
    if (!f || !me) return '';
    if (f.issuer?.id === me) return "You issued this one, so you can't second it.";
    if (f.fine_offender.some((o) => o.member?.id === me)) return "You're being fined, so you can't second it.";
    if (f.fine_second.some((s) => s.member_id === me)) return "You've already seconded this.";
    if (f.state !== 'proposed' && f.state !== 'valid') return 'This fine can no longer be seconded.';
    return '';
  }

  /**
   * Mirrors raise_dispute: only someone being fined, only while valid, and only
   * inside the 48 hours from validation.
   */
  canDispute(): boolean {
    const f = this.fine();
    const me = this.myId();
    if (!f || !me || f.state !== 'valid') return false;
    if (!f.fine_offender.some((o) => o.member?.id === me)) return false;
    const validated = f.validated_at ? new Date(f.validated_at).getTime() : null;
    if (!validated) return false;
    return Date.now() - validated < 48 * 3_600_000;
  }

  async dispute(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.fines.raiseDispute(this.id(), this.why);
      this.sound.seconded();
      this.disputing.set(false);
      this.why = '';
      this.fine.set(await this.fines.fine(this.id()));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not raise the dispute.');
      this.sound.nope();
    } finally {
      this.busy.set(false);
    }
  }

  /** CG-2: your own, or anyone's if you are the admin. */
  canDelete(c: Comment): boolean {
    return c.member?.id === this.myId() || this.isAdmin();
  }

  async comment(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.fines.addComment(this.id(), this.draft.trim() || null, this.pickedGif()?.url ?? null);
      this.draft = '';
      this.pickedGif.set(null);
      this.picking.set(false);
      this.comments.set(await this.fines.comments(this.id()));
      this.sound.tap();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not post that.');
      this.sound.nope();
    } finally {
      this.busy.set(false);
    }
  }

  async removeComment(c: Comment): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.fines.deleteComment(c.id);
      this.comments.set(await this.fines.comments(this.id()));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not delete that.');
      this.sound.nope();
    } finally {
      this.busy.set(false);
    }
  }

  togglePicker(): void {
    const next = !this.picking();
    this.picking.set(next);
    // Open on trending, which is what an empty search returns.
    if (next && this.gifs().length === 0) void this.searchGifs();
  }

  async searchGifs(): Promise<void> {
    this.searching.set(true);
    this.error.set(null);
    try {
      this.gifs.set(await this.fines.searchGifs(this.gifQuery.trim()));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not reach Giphy.');
    } finally {
      this.searching.set(false);
    }
  }

  choose(g: Gif): void {
    this.pickedGif.set(g);
    this.picking.set(false);
    this.sound.tap();
  }

  /** EV-8: the issuer or an admin. */
  canRemoveProof(): boolean {
    const f = this.fine();
    return !!f?.proof_ref && (f.issuer?.id === this.myId() || this.isAdmin());
  }

  async dropProof(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.media.removeFineProof(this.id());
      this.proofUrl.set(null);
      this.fine.set(await this.fines.fine(this.id()));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not remove the proof.');
    } finally {
      this.busy.set(false);
    }
  }

  /**
   * RM-5: never proof, never what anybody owes, never a dispute in progress.
   * Only a valid fine, its reason and its amount.
   */
  async shareFine(): Promise<void> {
    const f = this.fine();
    if (!f) return;
    const who = f.fine_offender.map((o) => o.member?.display_name ?? 'someone').join(' and ');
    const how = await this.sharer.share(
      `${who} copped ${this.money(f.amount_cents)} on Oops — "${f.reason}" — and it was seconded.`,
    );
    this.shareLabel.set(shareLabelFor(how));
    if (how === 'copied') setTimeout(() => this.shareLabel.set('Share this one'), 2500);
  }

  async doVoid(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.fines.voidFine(this.id(), this.voidReason.trim());
      this.voiding.set(false);
      this.voidReason = '';
      this.fine.set(await this.fines.fine(this.id()));
      this.sound.nope();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not void it.');
    } finally {
      this.busy.set(false);
    }
  }

  async restore(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.fines.restoreFine(this.id());
      this.fine.set(await this.fines.fine(this.id()));
      this.sound.seconded();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not put it back.');
    } finally {
      this.busy.set(false);
    }
  }

  label(state: string): string {
    return state.replace('_', ' ');
  }

  remaining(expiresAt: string): string {
    const ms = new Date(expiresAt).getTime() - Date.now();
    if (ms <= 0) return 'closed';
    const hours = Math.floor(ms / 3_600_000);
    if (hours >= 24) {
      const days = Math.floor(hours / 24);
      return `${days} day${days === 1 ? '' : 's'} left`;
    }
    if (hours >= 1) return `${hours} hour${hours === 1 ? '' : 's'} left`;
    return `${Math.max(1, Math.floor(ms / 60_000))} min left`;
  }

  async second(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.fines.second(this.id());
      this.fine.set(await this.fines.fine(this.id()));
      this.sound.seconded();
      this.justSeconded.set(true);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not second the fine.');
      this.sound.nope();
    } finally {
      this.busy.set(false);
    }
  }
}
