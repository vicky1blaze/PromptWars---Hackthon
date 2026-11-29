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

  it('classifies 429 rate limits, 4xx provider errors, empty responses, and recovers on 5xx retry', async () => {
    const rateLimitClient = new GeminiClient({
      apiKey: 'test-key',
      model: 'gemini-3.5-flash',
      fetchImpl: async () => ({ ok: false, status: 429 })
    });
    await expect(
      rateLimitClient.generatePromotionJson({ requestedLanguage: 'English' })
    ).rejects.toMatchObject({ category: 'RATE_LIMITED' });

    const badReqClient = new GeminiClient({
      apiKey: 'test-key',
      model: 'gemini-3.5-flash',
      fetchImpl: async () => ({ ok: false, status: 400 })
    });
    await expect(
      badReqClient.generatePromotionJson({ requestedLanguage: 'English' })
    ).rejects.toMatchObject({ category: 'PROVIDER_ERROR' });

    const emptyClient = new GeminiClient({
      apiKey: 'test-key',
      model: 'gemini-3.5-flash',
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        async json() {
          return { candidates: [{ finishReason: 'STOP', content: { parts: [] } }] };
        }
      })
    });
    await expect(
      emptyClient.generatePromotionJson({ requestedLanguage: 'English' })
    ).rejects.toMatchObject({ category: 'EMPTY_RESPONSE' });

    let attempts = 0;
    const retryRecoverClient = new GeminiClient({
      apiKey: 'test-key',
      model: 'gemini-3.5-flash',
      fetchImpl: async () => {
        attempts += 1;
        if (attempts === 1) return { ok: false, status: 503 };
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              candidates: [
                {
                  finishReason: 'STOP',
                  content: { parts: [{ text: '{"language":"English"}' }] }
                }
              ]
            };
          }
        };
      }
    });
    const recovered = await retryRecoverClient.generatePromotionJson({ requestedLanguage: 'English' });
    expect(attempts).toBe(2);
    expect(recovered.language).toBe('English');

    const abortClient = new GeminiClient({
      apiKey: 'test-key',
      model: 'gemini-3.5-flash',
      fetchImpl: async () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
    });
    await expect(
      abortClient.generatePromotionJson({ requestedLanguage: 'English' })
    ).rejects.toMatchObject({ category: 'TIMEOUT' });

    let persistent5xxAttempts = 0;
    const persistent5xxClient = new GeminiClient({
      apiKey: 'test-key',
      model: 'gemini-3.5-flash',
      fetchImpl: async () => {
        persistent5xxAttempts += 1;
        return { ok: false, status: 502 };
      }
    });
    await expect(
      persistent5xxClient.generatePromotionJson({ requestedLanguage: 'English' })
    ).rejects.toMatchObject({ category: 'PROVIDER_ERROR' });
    expect(persistent5xxAttempts).toBe(2);
  });
});
