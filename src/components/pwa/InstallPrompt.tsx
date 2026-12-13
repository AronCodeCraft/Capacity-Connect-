import { useEffect, useState } from 'react';
import { X, Download, Smartphone } from 'lucide-react';
import { Button } from '../ui';

export function InstallPrompt() {
  const [show, setShow] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    // Detect iOS
    setIsIOS(
      /iPad|iPhone|iPod/.test(navigator.userAgent) &&
      !('MSStream' in window)
    );

    // Listen for beforeinstallprompt (Android/Chrome)
    const handler = (e: BeforeInstallPromptEvent) => {
      e.preventDefault();
      setDeferredPrompt(e);
      // Show after a delay so it doesn't interfere with initial load
      setTimeout(() => setShow(true), 5000);
    };
    window.addEventListener('beforeinstallprompt', handler as EventListener);

    // If already installed or on iOS, don't show
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    if (isStandalone || isIOS) {
      setShow(false);
    }

    return () => window.removeEventListener('beforeinstallprompt', handler as EventListener);
  }, [isIOS]);

  async function handleInstall() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setShow(false);
    }
    setDeferredPrompt(null);
  }

  function handleDismiss() {
    setShow(false);
    // Don't show again for 7 days
    localStorage.setItem('installPromptDismissed', Date.now().toString());
  }

  // Don't show if dismissed recently
  useEffect(() => {
    const dismissed = localStorage.getItem('installPromptDismissed');
    if (dismissed && Date.now() - Number(dismissed) < 7 * 24 * 60 * 60 * 1000) {
      setShow(false);
    }
  }, []);

  if (!show || !deferredPrompt) return null;

  return (
    <div
      className="fixed bottom-4 left-4 right-4 md:bottom-6 md:left-auto md:right-6 md:w-80 z-50 animate-in slide-in-from-bottom-2 duration-300"
      role="dialog"
      aria-label="Install app"
    >
      <div className="bg-surface border border-line rounded-xl shadow-xl p-4">
        <div className="flex items-start gap-3">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <Smartphone size={24} />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-label-m font-semibold text-ink">Install Capacity Connect</h3>
            <p className="text-body-s text-muted mt-1">
              Add to home screen for offline access and faster loading.
            </p>
          </div>
          <button
            onClick={handleDismiss}
            className="text-muted hover:text-ink transition-colors"
            aria-label="Dismiss"
          >
            <X size={18} />
          </button>
        </div>
        <div className="mt-3 flex gap-2">
          <Button
            onClick={handleInstall}
            leftIcon={<Download size={16} />}
            className="flex-1"
          >
            Install
          </Button>
          <Button
            variant="secondary"
            onClick={handleDismiss}
            className="flex-1"
          >
            Later
          </Button>
        </div>
      </div>
    </div>
  );
}

// Type for beforeinstallprompt event
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}