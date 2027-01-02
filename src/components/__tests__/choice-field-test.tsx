import { screen, userEvent } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { ChoiceField } from '@/components/choice-field';

import { renderWithProviders } from '../../../test/render-with-providers';

const choices = [
  { value: 'a', label: 'Apple' },
  { value: 'b', label: 'Banana' },
] as const;

describe('ChoiceField', () => {
  it('shows and announces an error', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await renderWithProviders(
      <ChoiceField label="Fruit" choices={choices} value="a" onChange={jest.fn()} error="Not in season." />,
    );

    expect(screen.getByText('Not in season.')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('Fruit: Not in season.');
  });

  it("can't be changed while disabled", async () => {
    const onChange = jest.fn();
    await renderWithProviders(<ChoiceField label="Fruit" choices={choices} value="a" onChange={onChange} disabled />);

    const banana = screen.getByRole('radio', { name: 'Banana' });
    expect(banana).toBeDisabled();
    await userEvent.setup().press(banana);
    expect(onChange).not.toHaveBeenCalled();
  });
});
