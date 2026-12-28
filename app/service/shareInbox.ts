import { keyboard } from './keyboardNative';

export interface SharedItem { id: string; text?: string; uri?: string; name?: string; size?: number }
export const getSharedItems = async (): Promise<SharedItem[]> => {
  if (!keyboard?.sharedItems) return [];
  return JSON.parse(await keyboard.sharedItems());
};
export const removeSharedItem = async (id: string) => { await keyboard?.removeSharedItem(id); };
