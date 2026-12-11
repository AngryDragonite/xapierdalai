import { buildSystemPrompt } from './prompt-builder';

describe('buildSystemPrompt – grammatical gender', () => {
  it('uses the addressee gender, neutral phrasing when unknown, none for onboarding samples', () => {
    expect(buildSystemPrompt('GRANDMA', 2, 'NOTIFICATION', 'FEMALE')).toContain('zrobiłaś');
    expect(buildSystemPrompt('GRANDMA', 2, 'NOTIFICATION', 'MALE')).toContain('zrobiłeś');
    expect(buildSystemPrompt('GRANDMA', 2, 'NOTIFICATION', null)).toContain('gender unknown');
    expect(buildSystemPrompt('GRANDMA', 2, 'ONBOARDING_SAMPLE', 'MALE')).not.toContain('ADDRESSEE');
  });
});
