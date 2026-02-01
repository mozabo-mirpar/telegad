declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData: string;
        initDataUnsafe?: Record<string, unknown>;
        ready: () => void;
        expand: () => void;
      };
    };
  }
}

export {};
