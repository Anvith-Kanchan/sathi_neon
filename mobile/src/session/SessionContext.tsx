import React, { createContext, useContext, useMemo, useReducer, useState } from 'react';
import type { RecognitionDecision } from '../../../frontend/src/types/asl';
import { INITIAL_TRANSCRIPT_STATE, transcriptReducer, type TranscriptAction, type TranscriptState } from '../../../frontend/src/transcript/transcriptReducer';

interface SessionContextValue {
  lastDecision: RecognitionDecision | null;
  setLastDecision: (decision: RecognitionDecision | null) => void;
  transcript: TranscriptState;
  dispatchTranscript: (action: TranscriptAction) => void;
}
const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: React.PropsWithChildren) {
  const [lastDecision, setLastDecision] = useState<RecognitionDecision | null>(null);
  const [transcript, dispatchTranscript] = useReducer(transcriptReducer, INITIAL_TRANSCRIPT_STATE);
  const value = useMemo(
    () => ({ lastDecision, setLastDecision, transcript, dispatchTranscript }),
    [lastDecision, transcript],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useClearSignSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useClearSignSession must be used inside SessionProvider.');
  return value;
}
