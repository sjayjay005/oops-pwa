import { Injectable, inject } from '@angular/core';
import { ProofKind, isProofKind } from './media.service';
import { SupabaseService } from './supabase.service';

export type FineState =
  | 'proposed' | 'valid' | 'disputed' | 'upheld' | 'overturned'
  | 'payment_pending' | 'paid' | 'buried' | 'withdrawn';

export interface Member {
  id: string;
  display_name: string;
  role: string;
}

export interface FineType {
  id: string;
  name: string;
  amount_cents: number | null;
  min_cents: number | null;
  max_cents: number | null;
  sort: number;
}

export interface CommonFine {
  id: string;
  reason: string;
  fine_type_id: string;
  sort: number;
}

export interface Fine {
  id: string;
  amount_cents: number;
  split: 'each' | 'split';
  reason: string;
  state: FineState;
  created_at: string;
  expires_at: string;
  validated_at: string | null;
  proof_kind: 'photo' | 'video' | 'gif' | null;
  proof_ref: string | null;
  fine_type: { name: string } | null;
  issuer: { id: string; display_name: string } | null;
  fine_offender: { share_cents: number; state: FineState; member: { id: string; display_name: string } | null }[];
  fine_second: { member_id: string }[];
}

/** The issuer is disambiguated by constraint name: member is reachable from
 *  fine three ways, so PostgREST cannot guess which one is meant. */
const FINE_SELECT = `
  id, amount_cents, split, reason, state, created_at, expires_at, validated_at, proof_kind, proof_ref,
  fine_type ( name ),
  issuer:member!fine_issuer_id_fkey ( id, display_name ),
  fine_offender ( share_cents, state, member ( id, display_name ) ),
  fine_second ( member_id )
`;

/**
 * The message a function actually sent.
 *
 * supabase-js collapses every non-2xx from an Edge Function into the same
 * sentence -- "Edge Function returned a non-2xx status code" -- and hangs the
 * real response off error.context. Without unwrapping it, a function that
 * carefully explains itself is reduced to a status code nobody can act on.
 */
export function gifsFrom(payload: unknown): Gif[] {
  if (typeof payload !== 'object' || payload === null || !('gifs' in payload)) return [];
  const gifs: unknown = payload.gifs;
  return Array.isArray(gifs) ? gifs.filter(isGif) : [];
}

function isGif(value: unknown): value is Gif {
  if (typeof value !== 'object' || value === null) return false;
  const fields = ['id', 'title', 'preview', 'url'] as const;
  return fields.every((f) => f in value && typeof Reflect.get(value, f) === 'string');
}

export async function functionError(error: unknown): Promise<string> {
  const ctx = contextOf(error);
  if (ctx) {
    const fromBody = await errorFromBody(ctx);
    if (fromBody) return fromBody;
    if (hasStatus(ctx)) return `The server returned ${ctx.status}.`;
  }
  return error instanceof Error ? error.message : 'Something went wrong.';
}

interface WithJson {
  json: () => Promise<unknown>;
}

interface WithStatus {
  status: number;
}

function hasJson(value: object): value is WithJson {
  return 'json' in value && typeof value.json === 'function';
}

function hasStatus(value: object): value is WithStatus {
  return 'status' in value && typeof value.status === 'number';
}

function contextOf(error: unknown): object | null {
  if (typeof error !== 'object' || error === null || !('context' in error)) return null;
  const ctx: unknown = error.context;
  return typeof ctx === 'object' && ctx !== null ? ctx : null;
}

async function errorFromBody(ctx: object): Promise<string | null> {
  if (!hasJson(ctx)) return null;
  try {
    const body: unknown = await ctx.json();
    if (typeof body === 'object' && body !== null && 'error' in body) {
      const message: unknown = body.error;
      if (typeof message === 'string' && message) return message;
    }
  } catch {
    return null;
  }
  return null;
}

/** Cents to rands. Whole rands lose the decimals, because R5 reads better than R5.00. */
export function rands(cents: number): string {
  return cents % 100 === 0 ? `R${cents / 100}` : `R${(cents / 100).toFixed(2)}`;
}

const DISPUTE_OUTCOMES = ['upheld', 'overturned'] as const;
type DisputeOutcome = (typeof DISPUTE_OUTCOMES)[number];

function isDisputeOutcome(value: string | null): value is DisputeOutcome {
  return value !== null && DISPUTE_OUTCOMES.some((o) => o === value);
}

function withOutcome<T extends { outcome: string | null }>(
  row: T,
): Omit<T, 'outcome'> & { outcome: DisputeOutcome | null } {
  return { ...row, outcome: isDisputeOutcome(row.outcome) ? row.outcome : null };
}

function withProofKind<T extends { proof_kind: string | null }>(
  row: T,
): Omit<T, 'proof_kind'> & { proof_kind: ProofKind | null } {
  return { ...row, proof_kind: isProofKind(row.proof_kind) ? row.proof_kind : null };
}

export interface TabRow {
  member_id: string;
  display_name: string;
  unpaid_count: number;
  owed_cents: number;
  paid_cents: number;
}

export interface Share {
  fine_id: string;
  member_id: string;
  share_cents: number;
  state: FineState;
  fine: { id: string; reason: string; created_at: string; fine_type: { name: string } | null };
}

export interface Dispute {
  id: string;
  reason: string;
  created_at: string;
  closes_at: string;
  outcome: 'upheld' | 'overturned' | null;
  closed_at: string | null;
  member: { id: string; display_name: string } | null;
  fine: {
    id: string;
    amount_cents: number;
    reason: string;
    state: FineState;
    fine_type: { name: string } | null;
    issuer: { id: string; display_name: string } | null;
  };
  dispute_vote: { member_id: string; uphold: boolean }[];
}

/** member is reachable from fine_dispute two ways, so the raiser is named. */
const DISPUTE_SELECT = `
  id, reason, created_at, closes_at, outcome, closed_at,
  member:member!fine_dispute_member_id_fkey ( id, display_name ),
  fine!inner (
    id, amount_cents, reason, state,
    fine_type ( name ),
    issuer:member!fine_issuer_id_fkey ( id, display_name )
  ),
  dispute_vote ( member_id, uphold )
`;

export interface Comment {
  id: string;
  body: string | null;
  gif_url: string | null;
  created_at: string;
  member: { id: string; display_name: string } | null;
}

export interface Gif {
  id: string;
  title: string;
  preview: string;
  url: string;
}

@Injectable({ providedIn: 'root' })
export class FinesService {
  private readonly supabase = inject(SupabaseService);
  private get db() {
    return this.supabase.client;
  }

  async feed(): Promise<Fine[]> {
    const { data, error } = await this.db
      .from('fine')
      .select(FINE_SELECT)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;
    return (data ?? []).map(withProofKind);
  }

  async fine(id: string): Promise<Fine | null> {
    const { data, error } = await this.db.from('fine').select(FINE_SELECT).eq('id', id).maybeSingle();
    if (error) throw error;
    return data === null ? null : withProofKind(data);
  }

  async members(): Promise<Member[]> {
    const { data, error } = await this.db
      .from('member')
      .select('id, display_name, role')
      .eq('active', true)
      .order('display_name');
    if (error) throw error;
    return data ?? [];
  }

  async fineTypes(): Promise<FineType[]> {
    const { data, error } = await this.db
      .from('fine_type')
      .select('id, name, amount_cents, min_cents, max_cents, sort')
      .eq('active', true)
      .order('sort');
    if (error) throw error;
    return data ?? [];
  }

  async commonFines(): Promise<CommonFine[]> {
    const { data, error } = await this.db
      .from('common_fine')
      .select('id, reason, fine_type_id, sort')
      .order('sort');
    if (error) throw error;
    return data ?? [];
  }

  /** Returns the new fine's id. Every rule is enforced inside the function. */
  async issue(args: {
    fineTypeId: string;
    memberIds: string[];
    reason: string;
    split: 'each' | 'split';
    amountCents?: number | null;
  }): Promise<string> {
    const { data, error } = await this.db.rpc('issue_fine', {
      p_fine_type_id: args.fineTypeId,
      p_member_ids: args.memberIds,
      p_reason: args.reason,
      p_split: args.split,
      p_amount_cents: args.amountCents ?? null,
    });
    if (error) throw error;
    return data;
  }

  /** member_tab is a security_invoker view, so RLS already limits it to the team. */
  async claimMyPayment(path: string | null): Promise<number> {
    const { data, error } = await this.db.rpc('claim_my_payment', { p_path: path });
    if (error) throw error;
    return data;
  }

  async tab(): Promise<TabRow[]> {
    const { data, error } = await this.db
      .from('member_tab')
      .select('member_id, display_name, unpaid_count, owed_cents, paid_cents')
      .order('owed_cents', { ascending: false });
    if (error) throw error;
    return (data ?? []).flatMap((r) =>
      r.member_id === null || r.display_name === null
        ? []
        : [
            {
              member_id: r.member_id,
              display_name: r.display_name,
              unpaid_count: r.unpaid_count ?? 0,
              owed_cents: r.owed_cents ?? 0,
              paid_cents: r.paid_cents ?? 0,
            },
          ],
    );
  }

  /** Everything one person still owes. !inner so the fine-state filter applies. */
  async unpaidShares(memberId: string): Promise<Share[]> {
    const { data, error } = await this.db
      .from('fine_offender')
      .select('fine_id, member_id, share_cents, state, fine!inner(id, reason, created_at, fine_type(name))')
      .eq('member_id', memberId)
      .neq('state', 'paid')
      .in('fine.state', ['valid', 'upheld', 'payment_pending'])
      .order('created_at', { referencedTable: 'fine', ascending: false });
    if (error) throw error;
    return data ?? [];
  }

  async setSharePaid(fineId: string, memberId: string, paid: boolean): Promise<void> {
    const { error } = await this.db.rpc('set_share_paid', {
      p_fine_id: fineId,
      p_member_id: memberId,
      p_paid: paid,
    });
    if (error) throw error;
  }

  async disputes(): Promise<Dispute[]> {
    const { data, error } = await this.db
      .from('fine_dispute')
      .select(DISPUTE_SELECT)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;
    return (data ?? []).map(withOutcome);
  }

  async raiseDispute(fineId: string, reason: string): Promise<string> {
    const { data, error } = await this.db.rpc('raise_dispute', {
      p_fine_id: fineId,
      p_reason: reason,
    });
    if (error) throw error;
    return data;
  }

  async voteOnDispute(fineId: string, uphold: boolean): Promise<void> {
    const { error } = await this.db.rpc('cast_dispute_vote', {
      p_fine_id: fineId,
      p_uphold: uphold,
    });
    if (error) throw error;
  }

  async comments(fineId: string): Promise<Comment[]> {
    const { data, error } = await this.db
      .from('fine_comment')
      .select('id, body, gif_url, created_at, member ( id, display_name )')
      .eq('fine_id', fineId)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return data ?? [];
  }

  async addComment(fineId: string, body: string | null, gifUrl: string | null): Promise<string> {
    const { data, error } = await this.db.rpc('add_comment', {
      p_fine_id: fineId,
      p_body: body,
      p_gif_url: gifUrl,
    });
    if (error) throw error;
    return data;
  }

  async deleteComment(id: string): Promise<void> {
    const { error } = await this.db.rpc('delete_comment', { p_comment_id: id });
    if (error) throw error;
  }

  /**
   * Giphy through the app's own function, never from the browser: the key stays
   * on the server (CG-7), and the caller's token decides whose quota is spent.
   */
  async searchGifs(q: string): Promise<Gif[]> {
    const response = await this.supabase.client.functions.invoke<unknown>('giphy', {
      body: { q, limit: 24 },
    });
    const data: unknown = response.data;
    const error: unknown = response.error;
    if (error) throw new Error(await functionError(error));
    return gifsFrom(data);
  }

  async setFineTypeAmounts(
    id: string, amountCents: number | null, minCents: number | null, maxCents: number | null,
  ): Promise<void> {
    const { error } = await this.db.rpc('set_fine_type_amounts', {
      p_fine_type_id: id, p_amount_cents: amountCents,
      p_min_cents: minCents, p_max_cents: maxCents,
    });
    if (error) throw error;
  }

  async upsertCommonFine(id: string | null, fineTypeId: string, reason: string): Promise<string> {
    const { data, error } = await this.db.rpc('upsert_common_fine', {
      p_id: id, p_fine_type_id: fineTypeId, p_reason: reason, p_sort: 0,
    });
    if (error) throw error;
    return data;
  }

  async deleteCommonFine(id: string): Promise<void> {
    const { error } = await this.db.rpc('delete_common_fine', { p_id: id });
    if (error) throw error;
  }

  /** Admin only, checked in the database. A voided fine leaves play entirely. */
  async voidFine(fineId: string, reason: string): Promise<void> {
    const { error } = await this.db.rpc('void_fine', { p_fine_id: fineId, p_reason: reason });
    if (error) throw error;
  }

  async restoreFine(fineId: string): Promise<void> {
    const { error } = await this.db.rpc('restore_fine', { p_fine_id: fineId });
    if (error) throw error;
  }

  async second(fineId: string): Promise<void> {
    const { error } = await this.db.rpc('second_fine', { p_fine_id: fineId });
    if (error) throw error;
  }
}
