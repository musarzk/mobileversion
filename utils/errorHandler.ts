import { DeviceEventEmitter } from 'react-native';

export const GLOBAL_ERROR_EVENT = 'GLOBAL_ERROR';

export interface GlobalErrorPayload {
  title?: string;
  message: string;
  retryAction?: () => void;
}

/**
 * Triggers the global error modal from anywhere outside of the React Tree
 */
export const showError = (message: string, title?: string, retryAction?: () => void) => {
  DeviceEventEmitter.emit(GLOBAL_ERROR_EVENT, { title, message, retryAction } as GlobalErrorPayload);
};
