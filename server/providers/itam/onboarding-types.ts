/** Something the person has towards an item, or that is proposed for it. */
export interface PlanThing {
  readonly type: 'device' | 'stock' | 'seat';
  /** The device, the stock item or the entitlement. */
  readonly id: string;
  readonly label: string;
  /** A device already theirs: assigned, or reserved for them. */
  readonly state?: 'assigned' | 'reserved';
  /** Stock: how many. */
  readonly quantity?: number;
  /**
   * A subscription seat is held under an account: the person's e-mail is
   * proposed for it, and with no e-mail the seat cannot be assigned from
   * here (`needsAccount` without `account`).
   */
  readonly needsAccount?: boolean;
  readonly account?: string;
  /**
   * A per-device licence's seat goes to a device of theirs, not to them
   * (2026-10-28): the device it is proposed for, or `needsDevice` while
   * they have none assigned or reserved yet.
   */
  readonly holder?: {
    readonly type: 'device';
    readonly id: string;
    readonly label: string;
  };
  readonly needsDevice?: boolean;
  /**
   * Their devices a per-device seat may go to instead (更换, 2026-10-28):
   * each one not holding this product yet.
   */
  readonly holderChoices?: readonly {
    readonly id: string;
    readonly label: string;
  }[];
  /**
   * Which of a line's per-device seats this is, when it asks for more than
   * one: the same entitlement may be proposed twice, for two devices.
   */
  readonly slot?: number;
  /** A proposal Asset Steward chose in the background, with the reason it gave. */
  readonly source?: 'noco';
  readonly reason?: string;
  /**
   * A device Asset Steward chose over the one the rule would have proposed
   * (2026-10-22): that one, so the card can say what it replaced.
   */
  readonly instead?: { readonly id: string; readonly label: string };
  /** A planned thing: where it will come from, and from when. */
  readonly supply?: PlanSupply;
}

/**
 * Where a planned thing comes from, since it is not in stock now: an open
 * purchase order, or somebody leaving who hands it back.
 */
interface PlanSupply {
  readonly kind: 'order' | 'return';
  /**
   * The first day it can be handed over: the order's expected arrival, or
   * the leave date, plus the days a device takes to make ready. Null for an
   * order bought for them that is not placed yet.
   */
  readonly availableOn: string | null;
  readonly orderId?: string;
  readonly orderNo?: string;
  readonly orderStatus?: string;
  /** Who is leaving with it. */
  readonly fromId?: string;
  readonly fromName?: string;
}

/** Asset Steward's latest background run for this joiner, as the card shows it. */
export interface PlanAdvice {
  readonly runId: string;
  readonly status: 'running' | 'ready' | 'failed';
  readonly summary: string | null;
  readonly failure: string | null;
  readonly sessionId: string | null;
  readonly actorId: string;
  readonly createdAt: string;
  readonly finishedAt: string | null;
}
