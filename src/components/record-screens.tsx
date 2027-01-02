import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';

import { Button } from '@/components/button';
import { DeleteAction } from '@/components/delete-action';
import { FormScreen } from '@/components/form-screen';
import { ThemedText } from '@/components/themed-text';
import { WithPerson } from '@/components/with-person';
import type { ModelRepository, Person } from '@/lib/model';
import { goBack } from '@/lib/navigation';

/** Something kept about a person: a note or a gift. */
interface PersonRecord {
  id: string;
  personId: string;
}

export interface AddRecordScreenProps {
  title: string;
  /** The form. Call `close` once it's saved, or on Cancel. */
  children: (person: Person, repository: ModelRepository, close: () => void) => ReactNode;
}

/** A sheet for adding something to the person in the URL. */
export function AddRecordScreen({ title, children }: Readonly<AddRecordScreenProps>) {
  return (
    <WithPerson>
      {(person, repository) => (
        <FormScreen title={title}>
          {children(person, repository, () => {
            goBack(`/person/${person.id}`);
          })}
        </FormScreen>
      )}
    </WithPerson>
  );
}

export interface EditRecordScreenProps<T extends PersonRecord> {
  /** What it is, in lower case: "note". */
  noun: string;
  load: (repository: ModelRepository) => T | null;
  remove: (repository: ModelRepository, id: string) => Promise<void>;
  /** The form. Call `close` once it's saved, or on Cancel. */
  children: (record: T, repository: ModelRepository, close: () => void) => ReactNode;
}

function EditRecord<T extends PersonRecord>({
  noun,
  load,
  remove,
  children,
  personId,
  repository,
}: Readonly<EditRecordScreenProps<T> & { personId: string; repository: ModelRepository }>) {
  // Read once: after a delete, the form stays put while the sheet closes.
  const [record] = useState(() => load(repository));
  const title = noun.charAt(0).toUpperCase() + noun.slice(1);

  // Never existed, or was deleted (maybe on another device).
  if (record?.personId !== personId) {
    return (
      <FormScreen title={`${title} not found`}>
        <ThemedText>{`This ${noun} may have been deleted.`}</ThemedText>
        <Button
          label="Back to person"
          onPress={() => {
            router.dismissTo(`/person/${personId}`);
          }}
        />
      </FormScreen>
    );
  }

  const close = () => {
    goBack(`/person/${personId}`);
  };
  return (
    <FormScreen title={`Edit ${noun}`}>
      {children(record, repository, close)}
      <DeleteAction
        question={`Delete this ${noun}?`}
        warning="You can't undo this."
        confirmLabel={`Delete ${noun}`}
        onDelete={async () => {
          await remove(repository, record.id);
          AccessibilityInfo.announceForAccessibility(`${title} deleted`);
          close();
        }}
      />
    </FormScreen>
  );
}

/** A sheet for changing or deleting something kept about the person in the URL. */
export function EditRecordScreen<T extends PersonRecord>(props: Readonly<EditRecordScreenProps<T>>) {
  return (
    <WithPerson>
      {(person, repository) => <EditRecord {...props} personId={person.id} repository={repository} />}
    </WithPerson>
  );
}
