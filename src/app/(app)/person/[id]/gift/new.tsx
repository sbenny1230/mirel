import { GiftForm } from '@/components/gift-form';
import { AddRecordScreen } from '@/components/record-screens';

export default function AddGiftScreen() {
  return (
    <AddRecordScreen title="Add a gift idea">
      {(person, repository, close) => (
        <GiftForm
          personId={person.id}
          submitLabel="Save gift"
          onSubmit={async (values) => {
            await repository.createGift({ personId: person.id, ...values });
            close();
          }}
          onCancel={close}
        />
      )}
    </AddRecordScreen>
  );
}
