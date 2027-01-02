import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { GiftRow } from '@/components/gift-row';
import { Section, SectionGroup } from '@/components/section';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useGifts, useOccasions } from '@/hooks/use-gifts';
import type { Gift, GiftStatus, ModelRepository } from '@/lib/model';

export interface GiftsSectionProps {
  personId: string;
  repository: ModelRepository;
}

/** Gift ideas for someone, then what's bought, then what's been given (folded away). */
export function GiftsSection({ personId, repository }: Readonly<GiftsSectionProps>) {
  const gifts = useGifts(personId);
  const occasions = useOccasions(personId);
  const [showGiven, setShowGiven] = useState(false);
  const withStatus = (status: GiftStatus) => gifts.filter((gift) => gift.status === status);
  const given = withStatus('given');

  const rows = (items: readonly Gift[]) =>
    items.map((gift) => {
      const occasion = occasions.find(({ id }) => id === gift.occasionId);
      return (
        <GiftRow
          key={gift.id}
          gift={gift}
          occasion={occasion}
          onStatusChange={(status) =>
            // The model won't save a link to a deleted occasion, so drop it.
            repository.updateGift(gift.id, occasion ? { status } : { status, occasionId: null })
          }
        />
      );
    });

  const group = (title: string, items: readonly Gift[]) =>
    items.length === 0 ? null : <SectionGroup title={title}>{rows(items)}</SectionGroup>;

  return (
    <Section title="Gifts">
      {gifts.length === 0 ? <ThemedText themeColor="textSecondary">Spotted a good present?</ThemedText> : null}
      {group('Ideas', withStatus('idea'))}
      {group('Bought', withStatus('bought'))}
      {given.length === 0 ? null : (
        <View style={styles.group}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Given (${given.length})`}
            // aria-* rather than accessibilityState: react-native-web only passes these on.
            aria-expanded={showGiven}
            onPress={() => {
              setShowGiven(!showGiven);
            }}
            style={styles.toggle}
          >
            <ThemedText type="smallBold" themeColor="textSecondary">
              {`${showGiven ? '▾' : '▸'} Given (${given.length})`}
            </ThemedText>
          </Pressable>
          {showGiven ? rows(given) : null}
        </View>
      )}
      <Button
        label="Add gift idea"
        variant="secondary"
        onPress={() => {
          router.push(`/person/${personId}/gift/new`);
        }}
      />
    </Section>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.two },
  toggle: { minHeight: 48, justifyContent: 'center' },
});
