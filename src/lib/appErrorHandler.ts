import { Alert } from 'react-native';

export function installAppErrorHandler() {
  const errorUtils = (globalThis as typeof globalThis & {
    ErrorUtils?: {
      getGlobalHandler?: () => (error: Error, isFatal: boolean) => void;
      setGlobalHandler?: (handler: (error: Error, isFatal: boolean) => void) => void;
    };
  }).ErrorUtils;
  const previousHandler = errorUtils?.getGlobalHandler?.();

  errorUtils?.setGlobalHandler?.((error: Error, isFatal: boolean) => {
    console.error('SweetTreats app error:', error);

    if (isFatal) {
      Alert.alert(
        'Unexpected App Error',
        'SweetTreats encountered an unexpected problem. Please reopen the app.'
      );
    }

    previousHandler?.(error, isFatal);
  });
}
