import { censor } from '../src/copy/censor';

describe('censor (tryb z cenzurą)', () => {
  it('stars one vowel of strong profanity, keeps the word readable', () => {
    expect(censor('Ładuję, kurwa.')).toBe('Ładuję, k*rwa.');
    expect(censor('ch*j')).toBe('ch*j');
    expect(censor('Chuj z tym')).toBe('Ch*j z tym');
    expect(censor('spierdalaj')).toBe('sp*erdalaj');
    expect(censor('KURWA MAĆ')).toBe('K*RWA MAĆ');
  });

  it('catches prefixed and inflected forms', () => {
    expect(censor('zajebisty')).toBe('zaj*bisty');
    expect(censor('do kurwy nędzy')).toBe('do k*rwy nędzy');
    expect(censor('kurew')).toBe('k*rew');
  });

  it('leaves mild words and normal text alone', () => {
    const s = 'Do cholery, kurde, rusz dupę. Babcia czeka.';
    expect(censor(s)).toBe(s);
  });
});
