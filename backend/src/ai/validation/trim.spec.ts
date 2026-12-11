import { feedbackFor, trimToSentences } from './output-validator';

describe('trimToSentences', () => {
  const text = 'Pierwsze zdanie jest tutaj. Drugie zdanie też jest! Trzecie zdanie wychodzi poza limit?';

  it('keeps whole leading sentences that fit', () => {
    expect(trimToSentences(text, 60)).toBe('Pierwsze zdanie jest tutaj. Drugie zdanie też jest!');
  });

  it('returns null when the cut would leave less than half of the limit', () => {
    expect(trimToSentences('Krótko. ' + 'Bardzo długie drugie zdanie, które ciągnie się i ciągnie bez końca, aż przekroczy limit.', 80)).toBeNull();
  });

  it('returns null when the first sentence does not fit', () => {
    expect(trimToSentences('Jedno bardzo długie zdanie bez końca', 10)).toBeNull();
  });
});

describe('feedbackFor', () => {
  it('drops numbers from the length feedback', () => {
    expect(feedbackFor(['too long (234 > 180 chars)', 'numbers not present in facts: 7'])).toBe(
      'too long – write a clearly shorter text, at least one sentence less; numbers not present in facts: 7',
    );
  });
});
