import { FirestoreRepository } from './firestoreRepository.js';
import { InMemoryRepository } from './inMemoryRepository.js';

/**
 * Instantiates the persistence repository configured by environment variables.
 */
export function createRepository(env) {
  if (env.storageMode === 'firestore') {
    return new FirestoreRepository(env);
  }
  return new InMemoryRepository();
}
