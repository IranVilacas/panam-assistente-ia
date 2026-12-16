import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY_NAME = 'panam.apiKey.v1';

export async function loadJSON<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export async function saveJSON(key: string, value: unknown): Promise<void> {
  try { await AsyncStorage.setItem(key, JSON.stringify(value)); } catch { /* local only */ }
}

/**
 * A chave fica no cofre do sistema (Keychain/Keystore) no Android/iOS.
 * Na web, fica só na sessão do navegador (sessionStorage), nunca no Git/servidor nosso.
 */
export async function loadApiKey(): Promise<string> {
  try {
    if (Platform.OS === 'web') return globalThis.sessionStorage?.getItem(KEY_NAME) ?? '';
    return (await SecureStore.getItemAsync(KEY_NAME)) ?? '';
  } catch {
    return '';
  }
}
export async function saveApiKey(value: string): Promise<void> {
  const v = value.trim();
  try {
    if (Platform.OS === 'web') {
      if (v) globalThis.sessionStorage?.setItem(KEY_NAME, v);
      else globalThis.sessionStorage?.removeItem(KEY_NAME);
      return;
    }
    if (v) await SecureStore.setItemAsync(KEY_NAME, v);
    else await SecureStore.deleteItemAsync(KEY_NAME);
  } catch { /* ignore */ }
}

/** Segredos genéricos (ex.: token do GitHub) — mesmo cofre da chave de API. */
export async function loadSecret(name: string): Promise<string> {
  try {
    if (Platform.OS === 'web') return globalThis.sessionStorage?.getItem(name) ?? '';
    return (await SecureStore.getItemAsync(name)) ?? '';
  } catch { return ''; }
}
export async function saveSecret(name: string, value: string): Promise<void> {
  const v = value.trim();
  try {
    if (Platform.OS === 'web') {
      if (v) globalThis.sessionStorage?.setItem(name, v);
      else globalThis.sessionStorage?.removeItem(name);
      return;
    }
    if (v) await SecureStore.setItemAsync(name, v);
    else await SecureStore.deleteItemAsync(name);
  } catch { /* ignore */ }
}
