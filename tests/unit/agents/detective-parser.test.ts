/**
 * DetectiveAgent.parseAnalysisResponse: multi-line bullets and truncation marker
 */

import { DetectiveAgent, TRUNCATION_MARKER } from '../../../src/agents/DetectiveAgent';

// 'gemini' creates no LLM client - pure parser test, no network
const agent = new DetectiveAgent({ provider: 'gemini', apiKey: '', model: 'none' });

describe('DetectiveAgent.parseAnalysisResponse', () => {
  it('parses findings and follow-ups (EN markers)', () => {
    const result = agent.parseAnalysisResponse(
      'FINDINGS:\n- Fact one\n- Fact two\n\nCURIOSITY:\n- Question one?\n'
    );
    expect(result.findings).toEqual(['Fact one', 'Fact two']);
    expect(result.curiosityTriggers).toEqual(['Question one?']);
  });

  it('parses German markers', () => {
    const result = agent.parseAnalysisResponse(
      'ERKENNTNISSE:\n- Fakt eins\n\nNACHFRAGEN:\n- Frage eins?'
    );
    expect(result.findings).toEqual(['Fakt eins']);
    expect(result.curiosityTriggers).toEqual(['Frage eins?']);
  });

  it('joins wrapped continuation lines instead of dropping them', () => {
    const result = agent.parseAnalysisResponse(
      'ERKENNTNISSE:\n- Das widerspricht der Novelle, in\n  der Cardillac aus Besessenheit mordet.\n- Zweiter Fakt\n\nNACHFRAGEN:\n- Frage?'
    );
    expect(result.findings).toEqual([
      'Das widerspricht der Novelle, in der Cardillac aus Besessenheit mordet.',
      'Zweiter Fakt',
    ]);
  });

  it('ignores template placeholder lines "..."', () => {
    const result = agent.parseAnalysisResponse('FINDINGS:\n- Fact\n...\n\nCURIOSITY:\n- Q?\n...');
    expect(result.findings).toEqual(['Fact']);
    expect(result.curiosityTriggers).toEqual(['Q?']);
  });

  it('marks the last follow-up when the output was truncated', () => {
    const result = agent.parseAnalysisResponse('FINDINGS:\n- Fact\n\nCURIOSITY:\n- Cut off mid', true);
    expect(result.findings).toEqual(['Fact']);
    expect(result.curiosityTriggers).toEqual([`Cut off mid${TRUNCATION_MARKER}`]);
  });

  it('marks the last finding when truncation happened before the follow-up section', () => {
    const result = agent.parseAnalysisResponse('ERKENNTNISSE:\n- Fakt\n- Das "Verbrech', true);
    expect(result.findings).toEqual(['Fakt', `Das "Verbrech${TRUNCATION_MARKER}`]);
    expect(result.curiosityTriggers).toEqual([]);
  });

  it('drops a section header cut off at the token limit', () => {
    const result = agent.parseAnalysisResponse('FINDINGS:\n- Confirmed fact.\n\nCURIOS', true);
    expect(result.findings).toEqual([`Confirmed fact.${TRUNCATION_MARKER}`]);
  });

  it('keeps a genuine wrapped line in capitals that is no marker prefix', () => {
    const result = agent.parseAnalysisResponse('FINDINGS:\n- Mentions the\n  NASA');
    expect(result.findings).toEqual(['Mentions the NASA']);
  });

  it('adds no marker when not truncated', () => {
    const result = agent.parseAnalysisResponse('FINDINGS:\n- Fact');
    expect(result.findings).toEqual(['Fact']);
  });
});
