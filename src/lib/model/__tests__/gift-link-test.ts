import { isWebLink, occasionName, parseGift, ValidationError } from '..';
import { validateGift } from '../validation';

const gift = (url: string) => ({ personId: 'p', title: 'Pen', url });

describe('gift links', () => {
  it.each([
    'https://shop.example/pen?a=1#b',
    'http://shop.example',
    'HTTPS://SHOP.EXAMPLE',
    '  https://shop.example  ',
  ])('accepts %s', (url) => {
    expect(validateGift(gift(url)).url).toBe(url.trim());
  });

  it.each([
    'javascript:alert(1)',
    'JavaScript://shop.example/%0aalert(1)',
    'file:///etc/passwd',
    'data:text/html,hi',
    'mirel://person/1',
    'intent://x#Intent;end',
    'tel:123',
    'shop.example/pen',
    '//shop.example',
    'https://',
    'https:///pen',
    'https:shop.example',
    'https://shop.example/a pen',
    'https://shop.example\njavascript:alert(1)',
  ])('rejects %j', (url) => {
    expect(isWebLink(url)).toBe(false);
    expect(() => validateGift(gift(url))).toThrow(ValidationError);
    expect(() => validateGift(gift(url))).toThrow('Link must be a web address starting with http:// or https://.');
  });

  it('allows no link', () => {
    expect(validateGift(gift(' '))).not.toHaveProperty('url');
  });

  it('skips a synced gift with an unsafe link', () => {
    const fields = gift('javascript:alert(1)');
    expect(parseGift({ id: 'g', spaceId: 's', kind: 'gift', fields })).toBeNull();
  });
});

describe('occasionName', () => {
  it('uses its own name first, then its type', () => {
    expect(occasionName({ type: 'custom', label: 'Graduation' })).toBe('Graduation');
    expect(occasionName({ type: 'birthday', label: 'Big 40' })).toBe('Big 40');
    expect(occasionName({ type: 'birthday' })).toBe('Birthday');
    expect(occasionName({ type: 'anniversary' })).toBe('Anniversary');
  });
});
