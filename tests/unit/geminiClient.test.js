import { describe, expect, it } from 'vitest';
import { GeminiClient } from '../../backend/src/services/geminiClient.js';

describe('GeminiClient Response Parsing & Error Handling', () => {
  it('filters out thought parts and parses structured JSON cleanly', async () => {
    const mockFetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  { thought: true, text: 'Internal reasoning text that is not JSON' },
                  {
                    text: JSON.stringify({
                      language: 'Hindi',
                      campaignTitle: 'बटर बिस्किट ऑफर',
                      strategyLabel: 'Excess Clearance',
                      messageBody: 'अब ₹55.25 में पाएं।',
                      callToAction: 'आज ही ऑर्डर करें',
                      offerTerms: '15% छूट',
                      validityText: 'Valid 3 days',
                      factualClaimsUsed: ['₹55.25']
                    })
                  }
                ]
              }
            }
          ]
        };
      }
    });

    const client = new GeminiClient({
      apiKey: 'test-key',
      model: 'gemini-3.5-flash',
      fetchImpl: mockFetch
    });

    const result = await client.generatePromotionJson({
      requestedLanguage: 'Hindi',
      productName: 'Butter Marie Biscuits'
    });

    expect(result.language).toBe('Hindi');
    expect(result.campaignTitle).toBe('बटर बिस्किट ऑफर');
  });

  it('rejects truncated MAX_TOKENS responses with MALFORMED_OUTPUT', async () => {
    const mockFetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          candidates: [
            {
              finishReason: 'MAX_TOKENS',
              content: {
                parts: [{ text: '{"language":"Hindi","campaignTitle":"Cut off' }]
              }
            }
          ]
        };
      }
    });

    const client = new GeminiClient({
      apiKey: 'test-key',
      model: 'gemini-3.5-flash',
      fetchImpl: mockFetch
    });

    await expect(
      client.generatePromotionJson({ requestedLanguage: 'Hindi' })
    ).rejects.toMatchObject({ category: 'MALFORMED_OUTPUT' });
  });
});
