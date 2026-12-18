export type MonetagInAppOptions = {
  type: 'inApp';
  inAppSettings: {
    frequency: number;
    capping: number;
    interval: number;
    timeout: number;
    everyPage: boolean;
  };
};

declare global {
  interface Window {
    show_12503989?: (opts?: 'pop' | MonetagInAppOptions) => Promise<unknown> | void;
  }
}

export {};
