/**
 * Interrogation Orchestrator
 * Coordinates Detective and Witness agents to conduct interrogations
 */

import { BrowserWindow } from 'electron';
import { DetectiveAgent } from '../agents/DetectiveAgent';
import { WitnessAgent } from '../agents/WitnessAgent';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

/**
 * Fallback models when ANTHROPIC_MODEL / OPENAI_MODEL are not set in .env.
 */
export const DEFAULT_DETECTIVE_MODELS = {
  anthropic: 'claude-sonnet-4-20250514',
  openai: 'gpt-4o-mini',
} as const;

/**
 * Resolve the detective models actually used (single source for the
 * orchestrator and the UI label).
 */
export const getDetectiveModels = (): { anthropic: string; openai: string } => ({
  anthropic: process.env.ANTHROPIC_MODEL || DEFAULT_DETECTIVE_MODELS.anthropic,
  openai: process.env.OPENAI_MODEL || DEFAULT_DETECTIVE_MODELS.openai,
});

export interface InterrogationConfig {
  hypothesis: string;
  detectiveProvider: 'openai' | 'anthropic' | 'gemini';
  witnessMode: 'anythingllm' | 'langchain';
  // AnythingLLM mode config
  witnessWorkspaceSlug?: string;
  // LangChain mode config
  documentPath?: string;
  ollamaBaseUrl?: string;
  chromaBaseUrl?: string;
  collectionName?: string;
  iterationLimit: number;
  sessionId: string;
  language: 'de' | 'en';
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

export class InterrogationOrchestrator {
  private mainWindow: BrowserWindow | null;
  private activeSession: string | null = null;
  private abortControllers = new Map<string, AbortController>();
  private currentQaPairs: Array<{
    sequence: number;
    question: string;
    answer: string;
    timestamp: string;
  }> = [];

  constructor(mainWindow: BrowserWindow | null) {
    this.mainWindow = mainWindow;
  }

  /**
   * Start an interrogation session
   */
  async startInterrogation(config: InterrogationConfig): Promise<void> {
    // Prevent multiple concurrent sessions
    if (this.activeSession !== null) {
      throw new Error('Another interrogation session is already running');
    }

    this.activeSession = config.sessionId;
    this.currentQaPairs = []; // Reset Q&A pairs for new session

    // Create AbortController for this session
    const abortController = new AbortController();
    this.abortControllers.set(config.sessionId, abortController);

    try {
      // Initialize Detective Agent
      const detective = this.createDetective(config.detectiveProvider, config.language);

      // Initialize Witness Agent
      const witness = this.createWitness(config);

      // Reset chat history for new session to avoid contamination from previous sessions
      console.log('[Orchestrator] Resetting chat history for new session');
      await witness.resetChat();

      // Send initial progress event
      this.sendProgress({
        sessionId: config.sessionId,
        currentIteration: 0,
        totalIterations: config.iterationLimit,
        question: '',
        answer: '',
        findings: [],
        qaPairs: [],
        status: 'running',
      });

      // Run interrogation loop with abort signal
      const result = await detective.interrogate(
        config.hypothesis,
        witness,
        config.iterationLimit,
        abortController.signal,
        (progressUpdate) => {
          // Add Q&A pair to history
          this.currentQaPairs.push({
            sequence: progressUpdate.currentIteration,
            question: progressUpdate.question,
            answer: progressUpdate.answer,
            timestamp: new Date().toISOString(),
          });

          // Send progress update during interrogation
          this.sendProgress({
            sessionId: config.sessionId,
            currentIteration: progressUpdate.currentIteration,
            totalIterations: progressUpdate.totalIterations,
            question: progressUpdate.question,
            answer: progressUpdate.answer,
            findings: progressUpdate.findings,
            qaPairs: [...this.currentQaPairs],
            status: 'running',
          });
        }
      );

      // Send completion progress
      this.sendProgress({
        sessionId: config.sessionId,
        currentIteration: config.iterationLimit,
        totalIterations: config.iterationLimit,
        question: '',
        answer: '',
        findings: result.findings,
        qaPairs: this.currentQaPairs,
        status: 'completed',
      });

      this.activeSession = null;
      // Cleanup abort controller
      this.abortControllers.delete(config.sessionId);
    } catch (error) {
      // Send failure progress
      this.sendProgress({
        sessionId: config.sessionId,
        currentIteration: 0,
        totalIterations: config.iterationLimit,
        question: '',
        answer: '',
        findings: [],
        qaPairs: this.currentQaPairs,
        status: 'failed',
      });

      this.activeSession = null;
      // Cleanup abort controller
      this.abortControllers.delete(config.sessionId);
      throw error;
    }
  }

  /**
   * Stop the active interrogation session
   */
  stopInterrogation(sessionId: string): void {
    if (this.activeSession !== sessionId) {
      throw new Error('No matching active session to stop');
    }

    // IMPORTANT: Clear activeSession IMMEDIATELY to allow new sessions to start
    this.activeSession = null;

    // Abort the interrogation using the AbortController
    const abortController = this.abortControllers.get(sessionId);
    if (abortController) {
      abortController.abort();
      this.abortControllers.delete(sessionId);
    }

    // Send cancellation progress
    this.sendProgress({
      sessionId,
      currentIteration: 0,
      totalIterations: 0,
      question: '',
      answer: '',
      findings: [],
      qaPairs: this.currentQaPairs,
      status: 'failed',
    });
  }

  /**
   * Create Detective Agent based on provider
   */
  private createDetective(provider: 'openai' | 'anthropic' | 'gemini', language: 'de' | 'en'): DetectiveAgent {
    let apiKey: string;
    let model: string;

    switch (provider) {
      case 'anthropic':
        apiKey = process.env.ANTHROPIC_API_KEY || '';
        model = getDetectiveModels().anthropic;
        break;
      case 'openai':
        apiKey = process.env.OPENAI_API_KEY || '';
        model = getDetectiveModels().openai;
        break;
      case 'gemini':
        throw new Error('Gemini provider not yet implemented');
      default:
        throw new Error(`Unknown provider: ${provider}`);
    }

    if (!apiKey) {
      throw new Error(`API key not configured for provider: ${provider}`);
    }

    return new DetectiveAgent({
      provider,
      apiKey,
      model,
      initialStrategy: 'depth-first',
      language,
    });
  }

  /**
   * Create Witness Agent
   */
  private createWitness(config: InterrogationConfig): WitnessAgent {
    if (config.witnessMode === 'anythingllm') {
      const apiKey = process.env.ANYTHINGLLM_API_KEY || '';
      const baseUrl = process.env.ANYTHINGLLM_BASE_URL || 'http://localhost:3001';
      const workspaceSlug = config.witnessWorkspaceSlug || process.env.WITNESS_WORKSPACE_SLUG || '';

      if (!apiKey || !workspaceSlug) {
        throw new Error('AnythingLLM credentials not configured');
      }

      return new WitnessAgent({
        mode: 'anythingllm',
        language: config.language,
        anythingllm: {
          apiKey,
          baseUrl,
          workspaceSlug,
        },
      });
    } else if (config.witnessMode === 'langchain') {
      const documentPath = config.documentPath || '';
      const ollamaBaseUrl = config.ollamaBaseUrl || 'http://127.0.0.1:11434';
      const chromaBaseUrl = config.chromaBaseUrl || 'http://127.0.0.1:8000';
      const collectionName = config.collectionName || `witness-${config.sessionId}`;

      if (!documentPath) {
        throw new Error('Document path not configured for LangChain mode');
      }

      return new WitnessAgent({
        mode: 'langchain',
        language: config.language,
        langchain: {
          documentPath,
          ollamaBaseUrl,
          chromaBaseUrl,
          collectionName,
        },
      });
    } else {
      throw new Error(`Invalid witness mode: ${config.witnessMode}`);
    }
  }

  /**
   * Send progress event to renderer process
   */
  private sendProgress(progress: InterrogationProgress): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('interrogation:progress', progress);
    }
  }

  /**
   * Check if a session is currently active
   */
  isSessionActive(sessionId: string): boolean {
    return this.activeSession === sessionId;
  }

  /**
   * Get the active session ID
   */
  getActiveSessionId(): string | null {
    return this.activeSession;
  }
}
