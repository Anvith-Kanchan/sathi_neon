import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { RecognitionDecision, TranscriptToken } from '../../../frontend/src/types/asl';

interface SessionContextValue {
  lastDecision: RecognitionDecision | null;
  setLastDecision: (decision: RecognitionDecision | null) => void;
  tokens: TranscriptToken[];
  setTokens: React.Dispatch<React.SetStateAction<TranscriptToken[]>>;
}
const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: React.PropsWithChildren) {
  const [lastDecision, setLastDecision] = useState<RecognitionDecision | null>(null);
  const [tokens, setTokens] = useState<TranscriptToken[]>([]);
  const value = useMemo(() => ({ lastDecision, setLastDecision, tokens, setTokens }), [lastDecision, tokens]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useClearSignSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useClearSignSession must be used inside SessionProvider.');
  return value;
}
