import { useLocalSearchParams } from 'expo-router';

import { GiftForm } from '@/components/gift-form';
import { EditRecordScreen } from '@/components/record-screens';

export default function EditGiftScreen() {
  const { giftId } = useLocalSearchParams<{ giftId: string }>();
  return (
    <EditRecordScreen
      noun="gift"
      load={(repository) => repository.getGift(giftId)}
      remove={(repository, id) => repository.removeGift(id)}
    >
      {(gift, repository, close) => (
        <GiftForm
          personId={gift.personId}
          initial={gift}
          submitLabel="Save changes"
          onSubmit={async (values) => {
            // Optional fields left empty are cleared.
            await repository.updateGift(gift.id, values);
            close();
          }}
          onCancel={close}
        />
      )}
    </EditRecordScreen>
  );
}
