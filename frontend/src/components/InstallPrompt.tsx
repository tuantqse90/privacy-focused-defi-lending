import React, { useState, useEffect, useCallback } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'shadowlend-install-dismissed';

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(DISMISS_KEY) === '1');

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    setDeferredPrompt(null);
  }, [deferredPrompt]);

  const handleDismiss = useCallback(() => {
    setDismissed(true);
    sessionStorage.setItem(DISMISS_KEY, '1');
    setDeferredPrompt(null);
  }, []);

  if (!deferredPrompt || dismissed) return null;

  return (
    <div
      className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm glass-card p-4 flex items-center gap-3 z-[9998]"
      data-testid="install-prompt"
      role="banner"
    >
      <span className="flex-1 text-sm font-medium">Install ShadowLend</span>
      <button
        onClick={handleInstall}
        className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 transition-all"
        data-testid="install-btn"
      >
        Install
      </button>
      <button
        onClick={handleDismiss}
        className="text-monad-muted hover:text-monad-text text-base leading-none px-1 transition-colors"
        aria-label="Dismiss"
        data-testid="install-dismiss"
      >
        &times;
      </button>
    </div>
  );
}
