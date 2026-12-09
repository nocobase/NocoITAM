/**
 * One language's demo text (2026-12-09, as NocoCRM's `demo-content/`): the
 * same company told in that language. `demo.ts` holds the story's structure;
 * the words a record is written with live here. Change both languages
 * together, and append to a list rather than insert, so every index the
 * story gives a person keeps its meaning.
 */
export interface DemoContent {
  /** The free texts the story writes (descriptions, comments, reasons), by key. */
  readonly texts: Readonly<Record<string, string>>;
  /**
   * The people, by index: display name, mailbox and position; the leaver
   * (`LEAVER_INDEX`) has a username too, being IT and signing in.
   */
  readonly people: readonly DemoPerson[];
  /** The two people joining in the coming days. */
  readonly joiners: readonly DemoPerson[];
  /**
   * The IT staff who sign in: the asset manager who decides the requests
   * (`approver`), the one who writes the demo (`writer`) and IT support.
   */
  readonly staff: readonly {
    readonly key: 'approver' | 'writer' | 'support';
    readonly username: string;
    readonly name: string;
    readonly mail: string;
    readonly position: string;
  }[];
  /** The reseller, the repair shop and the recycler the story deals with. */
  readonly vendors: Readonly<
    Record<'reseller' | 'repair' | 'recycler', DemoVendorText>
  >;
  /** The rest of the address book, by `MORE_VENDORS` key. */
  readonly moreVendors: Readonly<
    Record<
      'apple' | 'network' | 'office' | 'japan' | 'software' | 'lessor',
      DemoVendorText & { readonly notes?: string }
    >
  >;
  /** Each catalogue model's specification, by model name (`CATALOGUE_MODELS`). */
  readonly modelSpecs: Readonly<Record<string, string>>;
  /** The rest of the company, by `CREW` index: name, mailbox and position. */
  readonly crew: readonly (readonly [string, string, string])[];
}

export interface DemoVendorText {
  readonly name: string;
  readonly contact: string;
  readonly address: string;
}

export interface DemoPerson {
  readonly name: string;
  readonly mail: string;
  readonly position: string;
  readonly username?: string;
}
