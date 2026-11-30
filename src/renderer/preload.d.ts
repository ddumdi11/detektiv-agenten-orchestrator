/**
 * TypeScript definitions for window.electronAPI
 * Exposes IPC methods to renderer process via Context Bridge
 */

export interface ElectronAPI {
  interrogation: {
    start: (args: {
      hypothesis: string;
      iterationLimit: number;
      detectiveProvider: 'openai' | 'anthropic' | 'gemini';
      witnessMode: 'anythingllm' | 'langchain';
      witnessWorkspaceSlug?: string;
      documentPath?: string;
      ollamaBaseUrl?: string;
      chromaBaseUrl?: string;
      collectionName?: string;
      language: 'de' | 'en';
    }) => Promise<{ sessionId: string; status: string }>;

    stop: (sessionId: string) => Promise<{ status: string; partialResults: any }>;

    getStatus: (sessionId: string) => Promise<{
      currentIteration: number;
      qaPairs: any[];
      status: string;
    }>;

    onProgress: (callback: (progress: InterrogationProgress) => void) => () => void;
  };

  sessions: {
    list: () => Promise<{ sessions: SessionListItem[] }>;
    load: (sessionId: string) => Promise<InterrogationSession>;
  };

  documents: {
    upload: (file: any) => Promise<DocumentSource>; // File object from renderer
    list: () => Promise<{ documents: DocumentSource[] }>;
    delete: (documentId: string) => Promise<void>;
    getProgress: (documentId: string) => Promise<{ progress: number; status: string }>;
  };

  rag: {
    getSettings: () => Promise<{
      chunkSize: number;
      chunkOverlap: number;
      embeddingModel: string;
      ollamaBaseUrl: string;
      embeddingBatchSize: number;
      chromaBaseUrl: string;
      retrievalK: number;
      scoreThreshold: number;
      generationModel: string;
      generationTemperature: number;
    }>;
    saveSettings: (settings: any) => Promise<{ status: string }>;
  };

  config: {
    updateCredentials: (args: {
      provider: 'openai' | 'anthropic' | 'gemini';
      apiKey: string;
      model: string;
    }) => Promise<{ status: string }>;

    getDefaultDetective: () => Promise<string | null>;
    getDefaultWitness: () => Promise<string>;
    getDetectiveModels: () => Promise<{ anthropic: string; openai: string }>;
    getRaw: () => Promise<string>;
  };
}

export interface InterrogationProgress {
  sessionId: string;
  currentIteration: number;
  totalIterations: number;
  question: string;
  answer: string;
  findings: string[];
  qaPairs?: Array<{
    sequence: number;
    question: string;
    answer: string;
    timestamp: string;
  }>;
  status: 'running' | 'completed' | 'failed' | 'limit-reached';
}

export interface SessionListItem {
  id: string;
  hypothesis: string;
  startTime: string;
  endTime?: string;
  status: string;
  detectiveProvider: 'openai' | 'anthropic' | 'gemini';
  currentIteration: number;
  iterationLimit: number;
  consistencyScore?: number;
}

export interface InterrogationSession {
  id: string;
  hypothesis: {
    text: string;
    createdAt: string;
  };
  startTime: string;
  endTime?: string;
  status: 'running' | 'completed' | 'failed' | 'limit-reached';
  iterationLimit: number;
  currentIteration: number;
  detectiveProvider: 'openai' | 'anthropic' | 'gemini';
  witnessMode: 'anythingllm' | 'langchain';
  witnessWorkspaceSlug?: string;
  documentPath?: string;
  ollamaBaseUrl?: string;
  chromaBaseUrl?: string;
  collectionName?: string;
  language: 'de' | 'en';
  qaPairs: Array<{
    sequence: number;
    question: string;
    answer: string;
    timestamp: string;
    providerUsed?: string;
    gapAnalysis?: {
      gaps: Array<{ category: string; description: string }>;
      completenessScore: number;
      requiresFollowUp: boolean;
    };
  }>;
  auditTrail: Array<{
    timestamp: string;
    event: 'provider_switch' | 'timeout' | 'error';
    reason: string;
  }>;
  auditResult?: {
    consistencyScore: number;
    contradictions: Array<{ description: string; locations: string[] }>;
    remainingGaps: string[];
    summary: string;
  };
}

export interface DocumentSource {
  id: string;
  workspaceId: string;
  filePath: string;
  filename: string;
  fileType: 'pdf' | 'txt' | 'docx';
  fileSizeBytes: number;
  uploadTimestamp: string;
  embeddingStatus: 'pending' | 'processing' | 'completed' | 'failed';
  embeddingProgress: number;
  embeddingError?: string;
  chunkCount: number;
  totalTokens: number;
  vectorStoreCollectionId: string;
  extractedMetadata?: {
    title?: string;
    author?: string;
    pageCount?: number;
    sections?: string[];
  };
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
