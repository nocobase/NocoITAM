import { createUuid } from '@nocobase/app-client';
import { useState, useRef } from 'react';
import { errorMessage } from './format.js';

export type Mode = 'organise' | 'adjust';

export interface Session {
  readonly mode: Mode;
  readonly phase: 'uploading' | 'reading' | 'done' | 'failed';
  readonly message?: string;
  /** The model answered but filled nothing: what it said, not an error. */
  readonly answered?: boolean;
}

export interface Turn {
  readonly id: string;
  readonly from: 'user' | 'ai';
  readonly text: string;
}

export function useCaptureSession() {
  const [session, setSession] = useState<Session>();
  const [turns, setTurns] = useState<readonly Turn[]>([]);
  const [summary, setSummary] = useState<string>();
  // Ignore answers after the dialog closes or a newer reading starts.
  const askedRef = useRef(0);
  const appendTurn = (from: Turn['from'], text: string) =>
    setTurns((current) => [...current, { id: createUuid(), from, text }]);
  const finish = (mode: Mode, said: string) => {
    if (mode === 'organise') {
      setSummary(said || undefined);
      setTurns([]);
    } else if (said) appendTurn('ai', said);
    setSession({ mode, phase: 'done' });
  };
  const fail = (asked: number, mode: Mode, error: unknown) => {
    if (asked === askedRef.current)
      setSession({ mode, phase: 'failed', message: errorMessage(error) });
  };
  return {
    session,
    setSession,
    turns,
    appendTurn,
    summary,
    askedRef,
    finish,
    fail,
  };
}
