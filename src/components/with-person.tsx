import { useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';

import { LoadingScreen } from '@/components/loading-screen';
import { PersonNotFound } from '@/components/person-not-found';
import { usePerson } from '@/hooks/use-people';
import type { ModelRepository, Person } from '@/lib/model';

/**
 * For routes under `/person/[id]`: loads the person named in the URL, showing
 * a spinner while the on-device data opens and "not found" if they don't exist.
 */
export function WithPerson({
  children,
}: Readonly<{ children: (person: Person, repository: ModelRepository) => ReactNode }>) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const found = usePerson(id);
  if (found === undefined) return <LoadingScreen />;
  if (!found) return <PersonNotFound />;
  return <>{children(found.person, found.repository)}</>;
}
